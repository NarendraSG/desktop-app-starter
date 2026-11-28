import { promises as fsp } from 'fs';
import sharp from 'sharp';
import type { OutputInfo } from 'sharp';
import {
  BACKGROUND_COLORS,
  CUSTOM_HEAD_RATIO,
  CUSTOM_PRESET_ID,
  findPreset,
  mmToPx,
} from '@shared/passport/presets';
import type { PassportCheck, PassportOptions } from '@shared/ipc/passport-types';
import { evaluateCompliance } from './compliance';
import {
  computeCropPadding,
  computeCropRect,
  computeFallbackCrop,
  type CropRect,
  type HeadMeasure,
} from './geometry';
import type { FaceBox } from './face-postprocess';
import type { ModelRuntime } from './ml';
import { encode } from './sheet';

/** Longest side of the working copy. Larger photos are shrunk to keep memory and time bounded. */
const MAX_WORKING_SIDE = 4000;
const MAX_CACHED_SOURCES = 4;
const PREVIEW_SIDE = 640;
/** Slight tightening of the matte so no halo of the old background survives at the edges. */
const MASK_CONTRAST = 1.3;
/** Used when the mask cannot locate the crown: crown sits this far above the face box, in face heights. */
const CROWN_FALLBACK_FACE_RATIO = 0.25;
const CROWN_MAX_FACE_RATIO = 0.75;

interface SourceEntry {
  rgb: Buffer;
  width: number;
  height: number;
  mask: Buffer | null;
  /** JPEG preview of the uploaded photo, made on first use. */
  preview: Buffer | null;
}

export interface RenderedPassport {
  buffer: Buffer;
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
  dpi: 150 | 300 | 600;
  format: 'jpg' | 'png';
  checks: PassportCheck[];
  /** JPEG preview of the uploaded photo (EXIF orientation applied, not otherwise edited). */
  originalPreview: Buffer;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function resolveBackground(options: PassportOptions): Rgb {
  if (options.background === 'original') return { r: 255, g: 255, b: 255 };
  if (options.background === 'custom') return hexToRgb(options.customBackgroundHex);
  return hexToRgb(BACKGROUND_COLORS[options.background]);
}

function resolveSpec(options: PassportOptions) {
  if (options.presetId === CUSTOM_PRESET_ID) {
    return {
      widthMm: options.customWidthMm,
      heightMm: options.customHeightMm,
      headMin: CUSTOM_HEAD_RATIO.min,
      headMax: CUSTOM_HEAD_RATIO.max,
    };
  }
  const preset = findPreset(options.presetId);
  if (!preset) throw new Error('Unknown passport preset');
  return {
    widthMm: preset.widthMm,
    heightMm: preset.heightMm,
    headMin: preset.headMinMm / preset.heightMm,
    headMax: preset.headMaxMm / preset.heightMm,
  };
}

/**
 * Finds the top of the head by scanning the person mask above the face box.
 * Returns null when the mask gives no usable answer.
 */
function findCrownFromMask(alpha: Buffer, width: number, height: number, face: FaceBox): number | null {
  const faceH = face.y2 - face.y1;
  const faceW = face.x2 - face.x1;
  const bandLeft = Math.max(0, Math.floor(face.x1 + faceW * 0.15));
  const bandRight = Math.min(width - 1, Math.ceil(face.x2 - faceW * 0.15));
  const minY = Math.max(0, Math.floor(face.y1 - faceH * CROWN_MAX_FACE_RATIO));
  const bandWidth = bandRight - bandLeft + 1;
  if (bandWidth <= 0) return null;
  const needed = Math.max(2, Math.floor(bandWidth * 0.04));
  for (let y = minY; y < Math.ceil(face.y1); y++) {
    let hits = 0;
    for (let x = bandLeft; x <= bandRight; x++) {
      if ((alpha[y * width + x] ?? 0) > 128) hits++;
    }
    if (hits >= needed) return y;
  }
  return null;
}

export class PassportPipeline {
  private readonly sources = new Map<string, SourceEntry>();

  constructor(private readonly runtime: ModelRuntime) {}

  private async loadSource(sourcePath: string): Promise<{ key: string; entry: SourceEntry }> {
    const stat = await fsp.stat(sourcePath);
    const key = `${sourcePath}|${stat.mtimeMs}|${stat.size}`;
    const cached = this.sources.get(key);
    if (cached) {
      this.sources.delete(key);
      this.sources.set(key, cached);
      return { key, entry: cached };
    }

    let decoded: { data: Buffer; info: OutputInfo };
    try {
      decoded = await sharp(sourcePath, { failOn: 'error' })
        .rotate() // apply the EXIF orientation
        .resize(MAX_WORKING_SIDE, MAX_WORKING_SIDE, { fit: 'inside', withoutEnlargement: true })
        .flatten({ background: { r: 255, g: 255, b: 255 } })
        .toColourspace('srgb')
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
    } catch (err) {
      if (typeof err === 'object' && err !== null && (err as NodeJS.ErrnoException).code === 'ENOENT') throw err;
      throw new Error('Unsupported or corrupt image', { cause: err });
    }

    const entry: SourceEntry = {
      rgb: decoded.data,
      width: decoded.info.width,
      height: decoded.info.height,
      mask: null,
      preview: null,
    };
    this.sources.set(key, entry);
    while (this.sources.size > MAX_CACHED_SOURCES) {
      const oldest = this.sources.keys().next().value;
      if (oldest === undefined) break;
      this.sources.delete(oldest);
    }
    return { key, entry };
  }

  private async ensurePreview(entry: SourceEntry): Promise<Buffer> {
    entry.preview ??= await sharp(entry.rgb, { raw: { width: entry.width, height: entry.height, channels: 3 } })
      .resize(PREVIEW_SIDE, PREVIEW_SIDE, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
    return entry.preview;
  }

  /** Full-size person mask (one byte per pixel), computed once per source photo. */
  private async ensureMask(entry: SourceEntry): Promise<Buffer> {
    if (entry.mask) return entry.mask;
    const small = await this.runtime.personMask(entry.rgb, entry.width, entry.height);
    entry.mask = await sharp(small.data, { raw: { width: small.width, height: small.height, channels: 1 } })
      .resize(entry.width, entry.height, { kernel: 'cubic' })
      .linear(MASK_CONTRAST, 255 * (0.5 - 0.5 * MASK_CONTRAST))
      .extractChannel(0) // sharp expands greyscale to 3 channels after resize/linear
      .raw()
      .toBuffer();
    return entry.mask;
  }

  async render(sourcePath: string, options: PassportOptions): Promise<RenderedPassport> {
    const { entry } = await this.loadSource(sourcePath);
    const spec = resolveSpec(options);
    const bg = resolveBackground(options);
    const keepOriginal = options.background === 'original';
    const { width: w, height: h } = entry;

    // 1. Colour adjustments on the photo itself, so the replaced background stays an exact colour.
    let adjust = sharp(entry.rgb, { raw: { width: w, height: h, channels: 3 } });
    if (options.brightness !== 0 || options.saturation !== 0) {
      adjust = adjust.modulate({
        brightness: 1 + options.brightness / 100,
        saturation: 1 + options.saturation / 100,
      });
    }
    if (options.contrast !== 0) {
      const a = 1 + options.contrast / 100;
      adjust = adjust.linear(a, 128 * (1 - a));
    }
    const adjusted = await adjust.raw().toBuffer();

    // 2. Attach the person mask as an alpha channel (opaque when the background is kept).
    const alpha = keepOriginal ? Buffer.alloc(w * h, 255) : await this.ensureMask(entry);
    const rgba = await sharp(adjusted, { raw: { width: w, height: h, channels: 3 } })
      .joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } })
      .raw()
      .toBuffer();

    // 3. Rotation and straightening; the exposed corners stay transparent.
    const angle = options.rotation + options.straighten;
    let working = sharp(rgba, { raw: { width: w, height: h, channels: 4 } });
    if (angle !== 0) working = working.rotate(angle, { background: { r: 0, g: 0, b: 0, alpha: 0 } });
    const rotated = await working.raw().toBuffer({ resolveWithObject: true });
    const rw = rotated.info.width;
    const rh = rotated.info.height;

    // 4. Find the face on the rotated photo.
    const flat = await sharp(rotated.data, { raw: { width: rw, height: rh, channels: 4 } })
      .flatten({ background: bg })
      .removeAlpha()
      .raw()
      .toBuffer();
    const faces = await this.runtime.detectFaces(flat, rw, rh);
    const face = faces.reduce<FaceBox | null>(
      (best, f) => (best && (best.x2 - best.x1) * (best.y2 - best.y1) >= (f.x2 - f.x1) * (f.y2 - f.y1) ? best : f),
      null,
    );

    // 5. Choose the crop.
    const aspect = spec.widthMm / spec.heightMm;
    let rect: CropRect;
    let head: HeadMeasure | null = null;
    if (face) {
      const faceH = face.y2 - face.y1;
      let crownY = face.y1 - faceH * CROWN_FALLBACK_FACE_RATIO;
      if (!keepOriginal) {
        const maskAlpha = await sharp(rotated.data, { raw: { width: rw, height: rh, channels: 4 } })
          .extractChannel(3)
          .raw()
          .toBuffer();
        const fromMask = findCrownFromMask(maskAlpha, rw, rh, face);
        if (fromMask !== null) crownY = fromMask;
      }
      head = { centerX: (face.x1 + face.x2) / 2, crownY, chinY: face.y2 };
      rect = computeCropRect({
        head,
        aspect,
        targetHeadRatio: (spec.headMin + spec.headMax) / 2,
        zoom: options.zoom,
        offsetX: options.offsetX,
        offsetY: options.offsetY,
      });
    } else {
      rect = computeFallbackCrop(rw, rh, aspect);
    }

    const rounded: CropRect = {
      left: Math.round(rect.left),
      top: Math.round(rect.top),
      width: Math.max(1, Math.round(rect.width)),
      height: Math.max(1, Math.round(rect.height)),
    };
    const pad = computeCropPadding(rounded, rw, rh);

    // 6. Crop (padding with transparency where the frame leaves the photo), flatten, resize, encode.
    const outW = mmToPx(spec.widthMm, options.dpi);
    const outH = mmToPx(spec.heightMm, options.dpi);
    // sharp always runs `extract` before `extend` inside one pipeline, so padding is its own pass.
    let padded = { data: rotated.data, width: rw, height: rh };
    if (pad.top || pad.bottom || pad.left || pad.right) {
      const extended = await sharp(rotated.data, { raw: { width: rw, height: rh, channels: 4 } })
        .extend({ ...pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .raw()
        .toBuffer({ resolveWithObject: true });
      padded = { data: extended.data, width: extended.info.width, height: extended.info.height };
    }
    const croppedBuffer = await sharp(padded.data, {
      raw: { width: padded.width, height: padded.height, channels: 4 },
    })
      .extract({
        left: rounded.left + pad.left,
        top: rounded.top + pad.top,
        width: rounded.width,
        height: rounded.height,
      })
      .flatten({ background: bg })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const finalImage = sharp(croppedBuffer.data, {
      raw: { width: croppedBuffer.info.width, height: croppedBuffer.info.height, channels: 3 },
    }).resize(outW, outH, { kernel: 'lanczos3', fit: 'fill' });
    const buffer = await encode(finalImage, options.format, options.dpi);

    // 7. Checks.
    let faceLuma: number | null = null;
    if (face) {
      const stats = await sharp(flat, { raw: { width: rw, height: rh, channels: 3 } })
        .extract({
          left: Math.floor(face.x1),
          top: Math.floor(face.y1),
          width: Math.max(1, Math.floor(face.x2 - face.x1)),
          height: Math.max(1, Math.floor(face.y2 - face.y1)),
        })
        .stats();
      const [r, g, b] = stats.channels;
      if (r && g && b) faceLuma = 0.299 * r.mean + 0.587 * g.mean + 0.114 * b.mean;
    }
    const checks = evaluateCompliance({
      faceCount: faces.length,
      headRatio: head ? (head.chinY - head.crownY) / rect.height : null,
      headMin: spec.headMin,
      headMax: spec.headMax,
      centerOffset: head ? (head.centerX - (rect.left + rect.width / 2)) / rect.width : null,
      headInsideFrame: head ? head.crownY >= rect.top && head.chinY <= rect.top + rect.height : true,
      resolutionRatio: rect.width / outW,
      faceLuma,
      backgroundKept: keepOriginal,
    });

    return {
      buffer,
      widthPx: outW,
      heightPx: outH,
      widthMm: spec.widthMm,
      heightMm: spec.heightMm,
      dpi: options.dpi,
      format: options.format,
      checks,
      originalPreview: await this.ensurePreview(entry),
    };
  }
}
