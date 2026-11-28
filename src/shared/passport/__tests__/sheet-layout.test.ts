import { describe, expect, it } from 'vitest';
import { computeSheetLayout, planSheet, sheetGridLimits } from '../sheet-layout';

const A4 = { sheetWidthMm: 210, sheetHeightMm: 297 };
const FOUR_BY_SIX = { sheetWidthMm: 101.6, sheetHeightMm: 152.4 };
const photo = { photoWidthMm: 35, photoHeightMm: 45 };

describe('computeSheetLayout (auto)', () => {
  it('fits 8 Indian-size photos on a 4 x 6 in sheet by turning it landscape', () => {
    const l = computeSheetLayout({ ...FOUR_BY_SIX, ...photo });
    expect(l).toMatchObject({ orientation: 'landscape', count: 8, cols: 4, rows: 2 });
  });

  it('fits the most photos on A4', () => {
    const l = computeSheetLayout({ ...A4, ...photo });
    expect(l.count).toBe(30);
    expect(l.orientation).toBe('portrait');
  });

  it('keeps every photo inside the margins', () => {
    const l = computeSheetLayout({ ...A4, ...photo });
    for (const p of l.positionsMm) {
      expect(p.x).toBeGreaterThanOrEqual(3 - 1e-6);
      expect(p.y).toBeGreaterThanOrEqual(3 - 1e-6);
      expect(p.x + 35).toBeLessThanOrEqual(l.widthMm - 3 + 1e-6);
      expect(p.y + 45).toBeLessThanOrEqual(l.heightMm - 3 + 1e-6);
    }
  });

  it('reports zero when the photo does not fit', () => {
    expect(computeSheetLayout({ ...FOUR_BY_SIX, ...photo, photoWidthMm: 300 }).count).toBe(0);
  });
});

describe('computeSheetLayout (chosen grid)', () => {
  it('honours a smaller number per row', () => {
    const l = computeSheetLayout({ ...A4, ...photo, columns: 3 });
    expect(l.cols).toBe(3);
    expect(l.rows).toBe(6);
    expect(l.orientation).toBe('portrait');
  });

  it('turns the paper when portrait cannot hold that many per row', () => {
    const l = computeSheetLayout({ ...A4, ...photo, columns: 7 });
    expect(l.orientation).toBe('landscape');
    expect(l.cols).toBe(7);
  });

  it('clamps a row count that is too large', () => {
    const l = computeSheetLayout({ ...A4, ...photo, columns: 2, rows: 99 });
    expect(l.rows).toBe(l.maxRows);
  });

  it('honours both columns and rows and centres the grid', () => {
    const l = computeSheetLayout({ ...A4, ...photo, columns: 2, rows: 2 });
    expect(l.count).toBe(4);
    const xs = l.positionsMm.map((p) => p.x);
    const left = Math.min(...xs);
    const right = l.widthMm - (Math.max(...xs) + 35);
    expect(left).toBeCloseTo(right);
  });

  it('falls back to the paper that holds the most per row when the request is impossible', () => {
    const l = computeSheetLayout({ ...A4, ...photo, columns: 20 });
    expect(l.cols).toBe(7);
    expect(l.orientation).toBe('landscape');
  });
});

describe('computeSheetLayout (margin and gap)', () => {
  it('fits more per row with a smaller margin and gap', () => {
    const tight = computeSheetLayout({ ...A4, ...photo, marginMm: 0, gapMm: 0 });
    expect(tight.cols).toBe(6);
    expect(tight.count).toBeGreaterThan(computeSheetLayout({ ...A4, ...photo }).count);
  });

  it('fits fewer with a larger margin and gap', () => {
    const loose = computeSheetLayout({ ...A4, ...photo, marginMm: 15, gapMm: 10 });
    expect(loose.count).toBeLessThan(computeSheetLayout({ ...A4, ...photo }).count);
  });

  it('spaces photos by the chosen gap', () => {
    const l = computeSheetLayout({ ...A4, ...photo, columns: 2, rows: 1, gapMm: 6 });
    const [a, b] = l.positionsMm;
    expect(b!.x - a!.x).toBeCloseTo(35 + 6);
  });

  it('can fit the 6 per row asked about once the spacing is tight', () => {
    const l = computeSheetLayout({ ...A4, ...photo, columns: 6, marginMm: 0, gapMm: 0 });
    expect(l.orientation).toBe('portrait');
    expect(l.cols).toBe(6);
  });
});

describe('sheetGridLimits', () => {
  it('uses the best orientation for each direction', () => {
    expect(sheetGridLimits({ ...A4, ...photo })).toEqual({ maxCols: 7, maxRows: 6 });
  });
});

describe('planSheet', () => {
  const size = { widthMm: 35, heightMm: 45 };

  it('centres one photo on a portrait 4 x 6 in page for "single"', () => {
    const l = planSheet('single', size, { columns: 4, rows: 4 });
    expect(l).toMatchObject({ count: 1, orientation: 'portrait', widthMm: 101.6, heightMm: 152.4 });
    expect(l.positionsMm[0]).toEqual({ x: (101.6 - 35) / 2, y: (152.4 - 45) / 2 });
  });

  it('uses the chosen grid for sheets', () => {
    expect(planSheet('a4', size, { columns: 3, rows: 2 }).count).toBe(6);
    expect(planSheet('4x6', size).count).toBe(8);
  });
});
