import { z } from 'zod';
import { MAX_SHEET_GRID, SHEET_SPACING_MAX_MM } from '@shared/passport/sheet-layout';
import {
  BACKGROUND_KINDS,
  CUSTOM_PRESET_ID,
  CUSTOM_SIZE_LIMITS,
  OUTPUT_FORMATS,
  PASSPORT_PRESETS,
  SHEET_LAYOUTS,
} from '@shared/passport/presets';

const presetId = z
  .string()
  .refine((id) => id === CUSTOM_PRESET_ID || PASSPORT_PRESETS.some((p) => p.id === id), 'Unknown preset');

const sizeMm = z.number().min(CUSTOM_SIZE_LIMITS.minMm).max(CUSTOM_SIZE_LIMITS.maxMm);

export const passportOptionsSchema = z.object({
  presetId,
  customWidthMm: sizeMm,
  customHeightMm: sizeMm,
  background: z.enum(BACKGROUND_KINDS),
  customBackgroundHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  format: z.enum(OUTPUT_FORMATS),
  dpi: z.union([z.literal(150), z.literal(300), z.literal(600)]),
  brightness: z.number().min(-50).max(50),
  contrast: z.number().min(-50).max(50),
  saturation: z.number().min(-50).max(50),
  rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  straighten: z.number().min(-15).max(15),
  zoom: z.number().min(0.7).max(1.5),
  offsetX: z.number().min(-0.5).max(0.5),
  offsetY: z.number().min(-0.5).max(0.5),
});

const pathSchema = z.string().min(1).max(4096);
const resultIdSchema = z.string().uuid();
const gridSizeSchema = z.number().int().min(0).max(MAX_SHEET_GRID).optional();
const spacingSchema = z.number().min(0).max(SHEET_SPACING_MAX_MM).optional();

export const passportProcessRequestSchema = z.object({
  path: pathSchema,
  options: passportOptionsSchema,
  /** Result of a previous run for the same photo; the main process frees it. */
  replaceResultId: resultIdSchema.optional(),
});

export const passportSaveRequestSchema = z.object({
  resultId: resultIdSchema,
  layout: z.enum(SHEET_LAYOUTS),
  columns: gridSizeSchema,
  rows: gridSizeSchema,
  marginMm: spacingSchema,
  gapMm: spacingSchema,
});

export const passportSaveAllRequestSchema = z.object({
  resultIds: z.array(resultIdSchema).min(1).max(100),
  layout: z.enum(SHEET_LAYOUTS),
});

export const passportPrintRequestSchema = z.object({
  resultId: resultIdSchema,
  layout: z.enum(SHEET_LAYOUTS),
  columns: gridSizeSchema,
  rows: gridSizeSchema,
  marginMm: spacingSchema,
  gapMm: spacingSchema,
});

export const passportHistoryOpenRequestSchema = z.object({ id: resultIdSchema });
export const passportHistoryDeleteRequestSchema = z.object({ id: resultIdSchema });

/** Shape of the history index file on disk. Anything that does not match is dropped. */
export const passportHistoryEntrySchema = z.object({
  id: resultIdSchema,
  updatedAt: z.number().int().nonnegative(),
  sourcePath: pathSchema,
  sourceName: z.string().min(1).max(512),
  presetLabel: z.string().max(200),
  options: passportOptionsSchema,
  widthMm: z.number().positive(),
  heightMm: z.number().positive(),
  widthPx: z.number().int().positive(),
  heightPx: z.number().int().positive(),
  dpi: z.union([z.literal(150), z.literal(300), z.literal(600)]),
  format: z.enum(OUTPUT_FORMATS),
  bytes: z.number().int().nonnegative(),
  checks: z.array(
    z.object({
      id: z.string().max(64),
      status: z.enum(['ok', 'warn', 'error']),
      message: z.string().max(500),
    }),
  ),
});

export const passportHistoryIndexSchema = z.object({
  version: z.literal(1),
  entries: z.array(passportHistoryEntrySchema),
});
