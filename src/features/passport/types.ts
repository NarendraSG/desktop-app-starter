import type { PassportCheck } from '@shared/ipc/types';
import type { BackgroundKind, OutputFormat, SheetLayout } from '@shared/passport/presets';

/** Settings shared by every photo in the list. */
export interface PassportSettings {
  presetId: string;
  customWidthMm: number;
  customHeightMm: number;
  background: BackgroundKind;
  customBackgroundHex: string;
  format: OutputFormat;
  dpi: 150 | 300 | 600;
  brightness: number;
  contrast: number;
  saturation: number;
  layout: SheetLayout;
  /** Photos per row on a sheet; 0 means as many as fit. */
  sheetColumns: number;
  /** Rows on a sheet; 0 means as many as fit. */
  sheetRows: number;
  /** Space between the paper edge and the photos, in millimetres. */
  sheetMarginMm: number;
  /** Space between photos, in millimetres. */
  sheetGapMm: number;
}

/** Framing chosen per photo. */
export interface PhotoGeometry {
  rotation: 0 | 90 | 180 | 270;
  straighten: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export interface ProcessedPhoto {
  resultId: string;
  dataUrl: string;
  originalDataUrl: string;
  widthPx: number;
  heightPx: number;
  widthMm: number;
  heightMm: number;
  bytes: number;
  checks: PassportCheck[];
}

export type PhotoStatus = 'queued' | 'processing' | 'done' | 'error';

export interface PhotoItem {
  id: string;
  path: string;
  name: string;
  geometry: PhotoGeometry;
  status: PhotoStatus;
  /** Last successful result; kept while a newer one is being produced. */
  result: ProcessedPhoto | null;
  error: string | null;
  /** Key of the settings and geometry the last run used. */
  renderedKey: string | null;
}
