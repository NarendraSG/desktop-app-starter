import { SHEET_SIZES_MM, type SheetLayout } from './presets';

// How copies of a passport photo are tiled on a sheet of paper. Pure maths, shared so
// the editor can show the result live and the main process prints exactly the same grid.

export const SHEET_MARGIN_MM = 3;
export const SHEET_GAP_MM = 2;

/** Largest margin and gap offered, in millimetres. */
export const SHEET_SPACING_MAX_MM = 20;

/** Limit for the "per row" and "rows" choices, matching the request schema. */
export const MAX_SHEET_GRID = 30;

export interface SheetInput {
  sheetWidthMm: number;
  sheetHeightMm: number;
  photoWidthMm: number;
  photoHeightMm: number;
  marginMm?: number;
  gapMm?: number;
  /** Photos per row. 0 or undefined means as many as fit. */
  columns?: number;
  /** Number of rows. 0 or undefined means as many as fit. */
  rows?: number;
}

export interface SheetLayoutResult {
  orientation: 'portrait' | 'landscape';
  widthMm: number;
  heightMm: number;
  cols: number;
  rows: number;
  count: number;
  /** Most that fit on this paper orientation, whatever was asked for. */
  maxCols: number;
  maxRows: number;
  /** Top-left of each photo, in millimetres from the sheet's top-left corner. */
  positionsMm: { x: number; y: number }[];
}

function fit(available: number, size: number, gap: number): number {
  if (size > available) return 0;
  // epsilon guards float error, e.g. 4 * 35 + 3 * 2 against 146.4
  return Math.floor((available + gap + 1e-6) / (size + gap));
}

function layoutFor(widthMm: number, heightMm: number, input: SheetInput): SheetLayoutResult {
  const margin = input.marginMm ?? SHEET_MARGIN_MM;
  const gap = input.gapMm ?? SHEET_GAP_MM;
  const maxCols = fit(widthMm - 2 * margin, input.photoWidthMm, gap);
  const maxRows = fit(heightMm - 2 * margin, input.photoHeightMm, gap);
  const cols = input.columns ? Math.min(input.columns, maxCols) : maxCols;
  const rows = input.rows ? Math.min(input.rows, maxRows) : maxRows;
  const gridW = cols * input.photoWidthMm + Math.max(0, cols - 1) * gap;
  const gridH = rows * input.photoHeightMm + Math.max(0, rows - 1) * gap;
  const startX = (widthMm - gridW) / 2;
  const startY = (heightMm - gridH) / 2;
  const positionsMm: { x: number; y: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      positionsMm.push({
        x: startX + c * (input.photoWidthMm + gap),
        y: startY + r * (input.photoHeightMm + gap),
      });
    }
  }
  return {
    orientation: widthMm > heightMm ? 'landscape' : 'portrait',
    widthMm,
    heightMm,
    cols,
    rows,
    count: cols * rows,
    maxCols,
    maxRows,
    positionsMm,
  };
}

/**
 * Picks the paper orientation that best fits the request. A grid that is fully
 * honoured wins; if neither can, the one closest to what was asked (more per row
 * when a row size was asked for, else more rows); then the one with more photos.
 * Portrait wins ties.
 */
export function computeSheetLayout(input: SheetInput): SheetLayoutResult {
  const candidates = [
    layoutFor(input.sheetWidthMm, input.sheetHeightMm, input),
    layoutFor(input.sheetHeightMm, input.sheetWidthMm, input),
  ];
  const honoured = (l: SheetLayoutResult) =>
    (!input.columns || l.cols === input.columns) && (!input.rows || l.rows === input.rows) ? 1 : 0;
  return candidates.reduce((best, c) => {
    if (honoured(c) !== honoured(best)) return honoured(c) > honoured(best) ? c : best;
    if (!honoured(c)) {
      const closeness = (l: SheetLayoutResult) => (input.columns ? l.cols : input.rows ? l.rows : 0);
      if (closeness(c) !== closeness(best)) return closeness(c) > closeness(best) ? c : best;
    }
    return c.count > best.count ? c : best;
  });
}

/** The most photos per row and rows any paper orientation allows, for building the choices. */
export function sheetGridLimits(input: Omit<SheetInput, 'columns' | 'rows'>): { maxCols: number; maxRows: number } {
  const portrait = layoutFor(input.sheetWidthMm, input.sheetHeightMm, input);
  const landscape = layoutFor(input.sheetHeightMm, input.sheetWidthMm, input);
  return {
    maxCols: Math.min(MAX_SHEET_GRID, Math.max(portrait.maxCols, landscape.maxCols)),
    maxRows: Math.min(MAX_SHEET_GRID, Math.max(portrait.maxRows, landscape.maxRows)),
  };
}

export interface SheetPlanOptions {
  columns?: number;
  rows?: number;
  marginMm?: number;
  gapMm?: number;
}

/**
 * The page the user will get for a layout choice: a sheet of copies, or (for `single`)
 * one photo centred on a 4 x 6 in page. Used by both the preview and the printed output.
 */
export function planSheet(
  layout: SheetLayout,
  photo: { widthMm: number; heightMm: number },
  options: SheetPlanOptions = {},
): SheetLayoutResult {
  const paper = SHEET_SIZES_MM[layout === 'single' ? '4x6' : layout];
  const input: SheetInput = {
    sheetWidthMm: paper.widthMm,
    sheetHeightMm: paper.heightMm,
    photoWidthMm: photo.widthMm,
    photoHeightMm: photo.heightMm,
    marginMm: options.marginMm,
    gapMm: options.gapMm,
    columns: layout === 'single' ? 0 : options.columns,
    rows: layout === 'single' ? 0 : options.rows,
  };
  const plan = computeSheetLayout(input);
  if (layout !== 'single' || plan.count === 0) return plan;
  return {
    orientation: 'portrait',
    widthMm: paper.widthMm,
    heightMm: paper.heightMm,
    cols: 1,
    rows: 1,
    maxCols: plan.maxCols,
    maxRows: plan.maxRows,
    count: 1,
    positionsMm: [{ x: (paper.widthMm - photo.widthMm) / 2, y: (paper.heightMm - photo.heightMm) / 2 }],
  };
}
