import { describe, expect, it } from 'vitest';
import { computeLetterbox, decodeDetections, nonMaxSuppression } from '../face-postprocess';
import { computeMattingSize } from '../matting-size';

describe('computeLetterbox', () => {
  it('pads the sides of a portrait image inside a landscape input', () => {
    const lb = computeLetterbox(600, 800, 640, 480);
    expect(lb.height).toBe(480);
    expect(lb.width).toBe(360);
    expect(lb.padX).toBe(140);
    expect(lb.padY).toBe(0);
  });
});

describe('decodeDetections', () => {
  const lb = computeLetterbox(600, 800, 640, 480);

  it('maps a box back to source pixels and drops weak scores', () => {
    // face covering the middle of the letterboxed area: x 0.4..0.6 of 640, y 0.25..0.75 of 480
    const scores = new Float32Array([0.1, 0.9, 0.9, 0.1]);
    const boxes = new Float32Array([0.4, 0.25, 0.6, 0.75, 0.1, 0.1, 0.2, 0.2]);
    const out = decodeDetections(scores, boxes, 640, 480, lb, 600, 800, 0.7);
    expect(out).toHaveLength(1);
    const box = out[0]!;
    expect(box.x1).toBeCloseTo(((0.4 * 640 - 140) / lb.scale));
    expect(box.y1).toBeCloseTo((0.25 * 480) / lb.scale);
    expect(box.y2).toBeCloseTo((0.75 * 480) / lb.scale);
  });

  it('clamps boxes to the image', () => {
    const scores = new Float32Array([0, 0.99]);
    const boxes = new Float32Array([-1, -1, 2, 2]);
    const [box] = decodeDetections(scores, boxes, 640, 480, lb, 600, 800, 0.7);
    expect(box).toMatchObject({ x1: 0, y1: 0, x2: 600, y2: 800 });
  });
});

describe('nonMaxSuppression', () => {
  it('keeps the best of overlapping boxes and separate boxes', () => {
    const kept = nonMaxSuppression(
      [
        { x1: 0, y1: 0, x2: 100, y2: 100, score: 0.8 },
        { x1: 5, y1: 5, x2: 105, y2: 105, score: 0.95 },
        { x1: 300, y1: 300, x2: 400, y2: 400, score: 0.9 },
      ],
      0.3,
    );
    expect(kept.map((b) => b.score)).toEqual([0.95, 0.9]);
  });
});

describe('computeMattingSize', () => {
  it('uses multiples of 32 with the short side near 512', () => {
    const s = computeMattingSize(3000, 4000);
    expect(s.width % 32).toBe(0);
    expect(s.height % 32).toBe(0);
    expect(s.width).toBe(512);
  });

  it('caps the long side', () => {
    expect(computeMattingSize(1000, 8000).height).toBeLessThanOrEqual(1024);
  });
});
