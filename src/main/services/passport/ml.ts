import path from 'path';
import * as ort from 'onnxruntime-node';
import sharp from 'sharp';
import { computeMattingSize } from './matting-size';
import {
  computeLetterbox,
  decodeDetections,
  nonMaxSuppression,
  type FaceBox,
} from './face-postprocess';

const FACE_MODEL = 'face-detector.onnx';
const FACE_INPUT_W = 640;
const FACE_INPUT_H = 480;
const FACE_SCORE_THRESHOLD = 0.7;
const FACE_NMS_IOU = 0.3;

const MATTING_MODEL = 'portrait-matting.onnx';

export interface PersonMask {
  /** Single-channel alpha matte, 0..255. */
  data: Buffer;
  width: number;
  height: number;
}

/**
 * Runs the two bundled ONNX models on the CPU. Everything is local: the
 * models ship with the app and nothing leaves the machine.
 */
export class ModelRuntime {
  private faceSession: Promise<ort.InferenceSession> | null = null;
  private mattingSession: Promise<ort.InferenceSession> | null = null;

  constructor(private readonly modelsDir: string) {}

  private load(file: string): Promise<ort.InferenceSession> {
    return ort.InferenceSession.create(path.join(this.modelsDir, file), { logSeverityLevel: 4 });
  }

  private face(): Promise<ort.InferenceSession> {
    this.faceSession ??= this.load(FACE_MODEL);
    return this.faceSession;
  }

  private matting(): Promise<ort.InferenceSession> {
    this.mattingSession ??= this.load(MATTING_MODEL);
    return this.mattingSession;
  }

  /** Detects faces in an RGB image and returns boxes in source pixels. */
  async detectFaces(rgb: Buffer, width: number, height: number): Promise<FaceBox[]> {
    const lb = computeLetterbox(width, height, FACE_INPUT_W, FACE_INPUT_H);
    const input = await sharp(rgb, { raw: { width, height, channels: 3 } })
      .resize(lb.width, lb.height, { kernel: 'lanczos3' })
      .extend({
        top: lb.padY,
        bottom: FACE_INPUT_H - lb.height - lb.padY,
        left: lb.padX,
        right: FACE_INPUT_W - lb.width - lb.padX,
        background: { r: 127, g: 127, b: 127 },
      })
      .raw()
      .toBuffer();

    const plane = FACE_INPUT_W * FACE_INPUT_H;
    const data = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i++) {
      for (let c = 0; c < 3; c++) {
        data[c * plane + i] = ((input[i * 3 + c] ?? 0) - 127) / 128;
      }
    }

    const session = await this.face();
    const out = await session.run({
      [session.inputNames[0] ?? 'input']: new ort.Tensor('float32', data, [1, 3, FACE_INPUT_H, FACE_INPUT_W]),
    });
    const scores = out['scores']?.data;
    const boxes = out['boxes']?.data;
    if (!(scores instanceof Float32Array) || !(boxes instanceof Float32Array)) {
      throw new Error('Face detector returned an unexpected output');
    }
    const decoded = decodeDetections(
      scores,
      boxes,
      FACE_INPUT_W,
      FACE_INPUT_H,
      lb,
      width,
      height,
      FACE_SCORE_THRESHOLD,
    );
    return nonMaxSuppression(decoded, FACE_NMS_IOU);
  }

  /** Estimates how much each pixel belongs to the person (alpha matte). */
  async personMask(rgb: Buffer, width: number, height: number): Promise<PersonMask> {
    const size = computeMattingSize(width, height);
    const input = await sharp(rgb, { raw: { width, height, channels: 3 } })
      .resize(size.width, size.height, { fit: 'fill', kernel: 'lanczos3' })
      .raw()
      .toBuffer();

    const plane = size.width * size.height;
    const data = new Float32Array(3 * plane);
    for (let i = 0; i < plane; i++) {
      for (let c = 0; c < 3; c++) {
        data[c * plane + i] = ((input[i * 3 + c] ?? 0) / 255 - 0.5) / 0.5;
      }
    }

    const session = await this.matting();
    const out = await session.run({
      [session.inputNames[0] ?? 'input']: new ort.Tensor('float32', data, [1, 3, size.height, size.width]),
    });
    const first = session.outputNames[0];
    const matte = first ? out[first]?.data : undefined;
    if (!(matte instanceof Float32Array) || matte.length !== plane) {
      throw new Error('Matting model returned an unexpected output');
    }
    const mask = Buffer.alloc(plane);
    for (let i = 0; i < plane; i++) {
      mask[i] = Math.round(Math.min(1, Math.max(0, matte[i] ?? 0)) * 255);
    }
    return { data: mask, width: size.width, height: size.height };
  }
}
