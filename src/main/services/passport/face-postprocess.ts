// Pure helpers for the UltraFace RFB-640 detector: letterboxing and box decoding.

export interface FaceBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  score: number;
}

export interface Letterbox {
  scale: number;
  padX: number;
  padY: number;
  width: number;
  height: number;
}

export function computeLetterbox(srcW: number, srcH: number, dstW: number, dstH: number): Letterbox {
  const scale = Math.min(dstW / srcW, dstH / srcH);
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  return { scale, padX: Math.floor((dstW - width) / 2), padY: Math.floor((dstH - height) / 2), width, height };
}

function iou(a: FaceBox, b: FaceBox): number {
  const ix = Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1));
  const iy = Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
  const inter = ix * iy;
  const union = (a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter;
  return union <= 0 ? 0 : inter / union;
}

export function nonMaxSuppression(boxes: FaceBox[], iouThreshold: number): FaceBox[] {
  const sorted = [...boxes].sort((a, b) => b.score - a.score);
  const kept: FaceBox[] = [];
  for (const box of sorted) {
    if (kept.every((k) => iou(k, box) < iouThreshold)) kept.push(box);
  }
  return kept;
}

/**
 * Turns the raw model output into boxes in source-image pixels.
 * `scores` is [n, 2] (background, face); `boxes` is [n, 4] normalised x1, y1, x2, y2.
 */
export function decodeDetections(
  scores: Float32Array,
  boxes: Float32Array,
  inputW: number,
  inputH: number,
  letterbox: Letterbox,
  srcW: number,
  srcH: number,
  scoreThreshold: number,
): FaceBox[] {
  const count = Math.floor(scores.length / 2);
  const out: FaceBox[] = [];
  for (let i = 0; i < count; i++) {
    const score = scores[i * 2 + 1] ?? 0;
    if (score < scoreThreshold) continue;
    const toSrcX = (v: number) => Math.min(srcW, Math.max(0, (v * inputW - letterbox.padX) / letterbox.scale));
    const toSrcY = (v: number) => Math.min(srcH, Math.max(0, (v * inputH - letterbox.padY) / letterbox.scale));
    const x1 = toSrcX(boxes[i * 4] ?? 0);
    const y1 = toSrcY(boxes[i * 4 + 1] ?? 0);
    const x2 = toSrcX(boxes[i * 4 + 2] ?? 0);
    const y2 = toSrcY(boxes[i * 4 + 3] ?? 0);
    if (x2 - x1 < 4 || y2 - y1 < 4) continue;
    out.push({ x1, y1, x2, y2, score });
  }
  return out;
}
