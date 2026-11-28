import { describe, expect, it } from 'vitest';
import {
  computeCropPadding,
  computeCropRect,
  computeFallbackCrop,
} from '../geometry';

const head = { centerX: 500, crownY: 200, chinY: 600 };

describe('computeCropRect', () => {
  const rect = computeCropRect({ head, aspect: 35 / 45, targetHeadRatio: 0.75, zoom: 1, offsetX: 0, offsetY: 0 });

  it('makes the head fill the target share of the crop height', () => {
    expect((head.chinY - head.crownY) / rect.height).toBeCloseTo(0.75);
  });

  it('keeps the requested aspect ratio', () => {
    expect(rect.width / rect.height).toBeCloseTo(35 / 45);
  });

  it('centres the face horizontally', () => {
    expect(rect.left + rect.width / 2).toBeCloseTo(head.centerX);
  });

  it('leaves room above the crown', () => {
    expect(rect.top).toBeLessThan(head.crownY);
    expect(head.chinY).toBeLessThan(rect.top + rect.height);
  });

  it('zooming in shrinks the crop', () => {
    const zoomed = computeCropRect({ head, aspect: 35 / 45, targetHeadRatio: 0.75, zoom: 1.25, offsetX: 0, offsetY: 0 });
    expect(zoomed.height).toBeCloseTo(rect.height / 1.25);
  });

  it('a positive offset moves the subject right and down inside the frame', () => {
    const moved = computeCropRect({ head, aspect: 35 / 45, targetHeadRatio: 0.75, zoom: 1, offsetX: 0.1, offsetY: 0.1 });
    expect(moved.left).toBeLessThan(rect.left);
    expect(moved.top).toBeLessThan(rect.top);
  });
});

describe('computeFallbackCrop', () => {
  it('fits the width of a landscape photo', () => {
    const r = computeFallbackCrop(4000, 3000, 0.5);
    expect(r.height).toBe(3000);
    expect(r.width).toBe(1500);
    expect(r.left).toBe(1250);
  });

  it('fits the width of a tall photo', () => {
    const r = computeFallbackCrop(1000, 4000, 1);
    expect(r.width).toBe(1000);
    expect(r.height).toBe(1000);
    expect(r.top).toBe(1500);
  });
});

describe('computeCropPadding', () => {
  it('is zero when the crop is inside the image', () => {
    expect(computeCropPadding({ left: 10, top: 10, width: 50, height: 50 }, 100, 100)).toEqual({
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    });
  });

  it('covers every side that sticks out', () => {
    expect(computeCropPadding({ left: -5, top: -2, width: 120, height: 110 }, 100, 100)).toEqual({
      top: 2,
      left: 5,
      right: 15,
      bottom: 8,
    });
  });
});
