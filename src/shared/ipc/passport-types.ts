// Cross-process types for the passport photo feature.
import type { BackgroundKind, OutputFormat, SheetLayout } from '@shared/passport/presets';

export interface PassportOptions {
  presetId: string;
  customWidthMm: number;
  customHeightMm: number;
  background: BackgroundKind;
  customBackgroundHex: string;
  format: OutputFormat;
  dpi: 150 | 300 | 600;
  /** -50..50, 0 = unchanged. */
  brightness: number;
  contrast: number;
  saturation: number;
  rotation: 0 | 90 | 180 | 270;
  /** Fine rotation in degrees, -15..15. */
  straighten: number;
  /** 0.7..1.5, 1 = the size that fits the head to the preset. */
  zoom: number;
  /** Fraction of the photo size the subject is shifted by, -0.5..0.5. */
  offsetX: number;
  offsetY: number;
}

export type PassportCheckStatus = 'ok' | 'warn' | 'error';

export interface PassportCheck {
  id: string;
  status: PassportCheckStatus;
  message: string;
}

// passport:process
export interface PassportProcessRequest {
  path: string;
  options: PassportOptions;
  replaceResultId?: string;
}

export type PassportProcessResponse =
  | {
      success: true;
      resultId: string;
      dataUrl: string;
      /** Downsized copy of the uploaded photo, for the side-by-side view. */
      originalDataUrl: string;
      widthPx: number;
      heightPx: number;
      widthMm: number;
      heightMm: number;
      bytes: number;
      checks: PassportCheck[];
    }
  | { success: false; error: string; code?: string };

// passport:save (single result, native save dialog)
export interface PassportSaveRequest {
  resultId: string;
  layout: SheetLayout;
  /** Photos per row on a sheet; 0 or missing means as many as fit. */
  columns?: number;
  /** Rows on a sheet; 0 or missing means as many as fit. */
  rows?: number;
  /** Space between the paper edge and the photos, in millimetres. */
  marginMm?: number;
  /** Space between photos, in millimetres. */
  gapMm?: number;
}

export type PassportSaveResponse =
  | { success: true; path: string }
  | { success: false; canceled?: boolean; error?: string; code?: string };

// passport:save-all (several results into a folder chosen in a native dialog)
export interface PassportSaveAllRequest {
  resultIds: string[];
  layout: SheetLayout;
}

export type PassportSaveAllResponse =
  | { success: true; directory: string; saved: number }
  | { success: false; canceled?: boolean; error?: string; code?: string };

// passport:print (opens the OS print dialog)
export interface PassportPrintRequest {
  resultId: string;
  layout: SheetLayout;
  columns?: number;
  rows?: number;
  marginMm?: number;
  gapMm?: number;
}

export type PassportPrintResponse =
  | { success: true }
  | { success: false; canceled?: boolean; error?: string; code?: string };

// ----- history -----

export interface PassportHistoryEntry {
  id: string;
  /** Milliseconds since the epoch, updated each time the photo is re-rendered. */
  updatedAt: number;
  sourcePath: string;
  sourceName: string;
  presetLabel: string;
  options: PassportOptions;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  dpi: 150 | 300 | 600;
  format: 'jpg' | 'png';
  bytes: number;
  checks: PassportCheck[];
}

export interface PassportHistoryItem extends PassportHistoryEntry {
  thumbDataUrl: string;
}

// passport:history-list
export type PassportHistoryListResponse =
  | { success: true; items: PassportHistoryItem[] }
  | { success: false; error: string; code?: string };

// passport:history-open (loads a stored photo so it can be saved or printed again)
export interface PassportHistoryOpenRequest {
  id: string;
}

export type PassportHistoryOpenResponse =
  | {
      success: true;
      entry: PassportHistoryEntry;
      resultId: string;
      dataUrl: string;
      originalDataUrl: string;
    }
  | { success: false; error: string; code?: string };

// passport:history-delete
export interface PassportHistoryDeleteRequest {
  id: string;
}

export type PassportHistoryDeleteResponse =
  | { success: true }
  | { success: false; error: string; code?: string };

// passport:history-clear
export type PassportHistoryClearResponse =
  | { success: true; removed: number }
  | { success: false; error: string; code?: string };
