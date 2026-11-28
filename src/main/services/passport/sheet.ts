import sharp from 'sharp';
import type { Sharp } from 'sharp';
import { mmToPx, type OutputFormat, type SheetLayout } from '@shared/passport/presets';
import { planSheet, type SheetLayoutResult } from '@shared/passport/sheet-layout';

export interface SheetResult {
  buffer: Buffer;
  layout: SheetLayoutResult;
}

/** Photos per row and rows (0 or missing means as many as fit), plus spacing in millimetres. */
export interface SheetGrid {
  columns?: number;
  rows?: number;
  marginMm?: number;
  gapMm?: number;
}

export interface SheetPhoto {
  buffer: Buffer;
  widthMm: number;
  heightMm: number;
  dpi: number;
  format: OutputFormat;
}

export function encode(image: Sharp, format: OutputFormat, dpi: number): Promise<Buffer> {
  const withDensity = image.withMetadata({ density: dpi });
  return format === 'png'
    ? withDensity.png({ compressionLevel: 9 }).toBuffer()
    : withDensity.jpeg({ quality: 95, chromaSubsampling: '4:4:4' }).toBuffer();
}

/** Tiles copies of the photo on a white sheet at the photo's DPI (see `planSheet`). */
export async function buildSheet(
  photo: SheetPhoto,
  layout: SheetLayout,
  grid: SheetGrid = {},
): Promise<SheetResult> {
  const plan = planSheet(layout, photo, grid);
  if (plan.count === 0) {
    throw new Error('Photo is larger than the sheet');
  }

  const canvas = sharp({
    create: {
      width: mmToPx(plan.widthMm, photo.dpi),
      height: mmToPx(plan.heightMm, photo.dpi),
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  });
  const composed = canvas.composite(
    plan.positionsMm.map((p) => ({
      input: photo.buffer,
      left: Math.round((p.x / 25.4) * photo.dpi),
      top: Math.round((p.y / 25.4) * photo.dpi),
    })),
  );
  return { buffer: await encode(composed, photo.format, photo.dpi), layout: plan };
}
