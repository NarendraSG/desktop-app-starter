// Passport photo specifications shared by the main process (cropping, checks)
// and the renderer (option lists). Head sizes are chin-to-crown guidelines
// published by each issuing authority or ICAO 9303 (70% to 80% of the photo
// height); confirm them with the authority before submitting an application.

export interface PassportPreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  headMinMm: number;
  headMaxMm: number;
}

export const CUSTOM_PRESET_ID = 'custom';

export const PASSPORT_PRESETS: readonly PassportPreset[] = [
  { id: 'india', label: 'India (35 x 45 mm)', widthMm: 35, heightMm: 45, headMinMm: 31.5, headMaxMm: 36 },
  { id: 'us', label: 'United States (2 x 2 in)', widthMm: 51, heightMm: 51, headMinMm: 25.4, headMaxMm: 34.9 },
  { id: 'uk', label: 'United Kingdom (35 x 45 mm)', widthMm: 35, heightMm: 45, headMinMm: 29, headMaxMm: 34 },
  { id: 'eu', label: 'EU / Schengen (35 x 45 mm)', widthMm: 35, heightMm: 45, headMinMm: 32, headMaxMm: 36 },
  { id: 'canada', label: 'Canada (50 x 70 mm)', widthMm: 50, heightMm: 70, headMinMm: 31, headMaxMm: 36 },
  { id: 'australia', label: 'Australia (35 x 45 mm)', widthMm: 35, heightMm: 45, headMinMm: 32, headMaxMm: 36 },
];

export const DEFAULT_PRESET_ID = 'india';

export const CUSTOM_SIZE_LIMITS = { minMm: 10, maxMm: 300 } as const;

/** Head range used for a custom size, as a fraction of the photo height. */
export const CUSTOM_HEAD_RATIO = { min: 0.5, max: 0.8 } as const;

export const OUTPUT_FORMATS = ['jpg', 'png'] as const;
export type OutputFormat = (typeof OUTPUT_FORMATS)[number];

export const DPI_OPTIONS = [150, 300, 600] as const;
export const DEFAULT_DPI = 300;

export const BACKGROUND_KINDS = ['white', 'off-white', 'light-blue', 'light-grey', 'custom', 'original'] as const;
export type BackgroundKind = (typeof BACKGROUND_KINDS)[number];

export const BACKGROUND_COLORS: Record<Exclude<BackgroundKind, 'custom' | 'original'>, string> = {
  white: '#ffffff',
  'off-white': '#f5f5f0',
  'light-blue': '#d6e6f5',
  'light-grey': '#e6e6e6',
};

export const SHEET_LAYOUTS = ['single', '4x6', 'a4'] as const;
export type SheetLayout = (typeof SHEET_LAYOUTS)[number];

/** Sheet paper sizes in millimetres, portrait. `single` has no sheet. */
export const SHEET_SIZES_MM: Record<Exclude<SheetLayout, 'single'>, { widthMm: number; heightMm: number }> = {
  '4x6': { widthMm: 101.6, heightMm: 152.4 },
  a4: { widthMm: 210, heightMm: 297 },
};

export function findPreset(id: string): PassportPreset | undefined {
  return PASSPORT_PRESETS.find((p) => p.id === id);
}

export function mmToPx(mm: number, dpi: number): number {
  return Math.max(1, Math.round((mm / 25.4) * dpi));
}
