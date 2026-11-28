import type { PassportOptions } from '@shared/ipc/types';
import { DEFAULT_DPI, DEFAULT_PRESET_ID, findPreset } from '@shared/passport/presets';
import { SHEET_GAP_MM, SHEET_MARGIN_MM } from '@shared/passport/sheet-layout';
import type { PassportSettings, PhotoGeometry, PhotoItem } from '../types';

export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'tif', 'tiff', 'avif'];
export const MAX_PHOTOS = 100;

export const DEFAULT_SETTINGS: PassportSettings = {
  presetId: DEFAULT_PRESET_ID,
  customWidthMm: 35,
  customHeightMm: 45,
  background: 'white',
  customBackgroundHex: '#ffffff',
  format: 'jpg',
  dpi: DEFAULT_DPI,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  layout: '4x6',
  sheetColumns: 0,
  sheetRows: 0,
  sheetMarginMm: SHEET_MARGIN_MM,
  sheetGapMm: SHEET_GAP_MM,
};

export const DEFAULT_GEOMETRY: PhotoGeometry = {
  rotation: 0,
  straighten: 0,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
};

export function isImagePath(p: string): boolean {
  const dot = p.lastIndexOf('.');
  return dot >= 0 && IMAGE_EXTENSIONS.includes(p.slice(dot + 1).toLowerCase());
}

export function fileNameOf(p: string): string {
  return p.split(/[\\/]/).pop() ?? p;
}

export function toOptions(settings: PassportSettings, geometry: PhotoGeometry): PassportOptions {
  const {
    layout: _layout,
    sheetColumns: _c,
    sheetRows: _r,
    sheetMarginMm: _m,
    sheetGapMm: _g,
    ...rest
  } = settings;
  return { ...rest, ...geometry };
}

/** Identifies what a render was made from. The sheet layout does not affect the photo. */
/** Copies the colour, size and output choices of a past run; framing is dropped and the sheet choices are kept. */
export function settingsFromOptions(
  options: PassportOptions,
  sheet: Pick<PassportSettings, 'layout' | 'sheetColumns' | 'sheetRows' | 'sheetMarginMm' | 'sheetGapMm'>,
): PassportSettings {
  const { rotation: _r, straighten: _s, zoom: _z, offsetX: _x, offsetY: _y, ...rest } = options;
  return { ...rest, ...sheet };
}

/** Photo size in millimetres for the current settings, before any photo has been processed. */
export function photoSizeFor(settings: PassportSettings): { widthMm: number; heightMm: number } {
  const preset = findPreset(settings.presetId);
  return preset
    ? { widthMm: preset.widthMm, heightMm: preset.heightMm }
    : { widthMm: settings.customWidthMm, heightMm: settings.customHeightMm };
}

export function renderKey(settings: PassportSettings, geometry: PhotoGeometry): string {
  return JSON.stringify(toOptions(settings, geometry));
}

export function isStale(item: PhotoItem, settings: PassportSettings): boolean {
  return item.renderedKey !== renderKey(settings, item.geometry);
}

/** The next photo that needs rendering, or null while one is running or all are current. */
export function nextToRender(items: readonly PhotoItem[], settings: PassportSettings): PhotoItem | null {
  if (items.some((i) => i.status === 'processing')) return null;
  return items.find((i) => isStale(i, settings)) ?? null;
}
