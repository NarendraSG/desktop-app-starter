import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GEOMETRY,
  DEFAULT_SETTINGS,
  fileNameOf,
  isImagePath,
  nextToRender,
  photoSizeFor,
  renderKey,
  settingsFromOptions,
  toOptions,
} from '../photo-queue';
import type { PhotoItem } from '../../types';

function item(over: Partial<PhotoItem> = {}): PhotoItem {
  return {
    id: 'a',
    path: '/photos/a.jpg',
    name: 'a.jpg',
    geometry: DEFAULT_GEOMETRY,
    status: 'queued',
    result: null,
    error: null,
    renderedKey: null,
    ...over,
  };
}

describe('defaults', () => {
  it('start with India, JPG, 300 DPI', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ presetId: 'india', format: 'jpg', dpi: 300 });
  });
});

describe('isImagePath / fileNameOf', () => {
  it('accepts supported images case-insensitively', () => {
    expect(isImagePath('C:\\Users\\me\\pic.JPG')).toBe(true);
    expect(isImagePath('/a/b/pic.webp')).toBe(true);
  });

  it('rejects other files', () => {
    expect(isImagePath('/a/notes.txt')).toBe(false);
    expect(isImagePath('/a/noextension')).toBe(false);
  });

  it('takes the file name from either path style', () => {
    expect(fileNameOf('C:\\Users\\me\\pic.jpg')).toBe('pic.jpg');
    expect(fileNameOf('/a/b/pic.jpg')).toBe('pic.jpg');
  });
});

describe('renderKey', () => {
  it('ignores the sheet choices, which do not change the photo', () => {
    expect(renderKey({ ...DEFAULT_SETTINGS, layout: 'a4', sheetColumns: 6, sheetRows: 2, sheetMarginMm: 8, sheetGapMm: 0 }, DEFAULT_GEOMETRY)).toBe(
      renderKey({ ...DEFAULT_SETTINGS, layout: 'single' }, DEFAULT_GEOMETRY),
    );
  });

  it('changes with settings and framing', () => {
    const base = renderKey(DEFAULT_SETTINGS, DEFAULT_GEOMETRY);
    expect(renderKey({ ...DEFAULT_SETTINGS, dpi: 600 }, DEFAULT_GEOMETRY)).not.toBe(base);
    expect(renderKey(DEFAULT_SETTINGS, { ...DEFAULT_GEOMETRY, zoom: 1.2 })).not.toBe(base);
  });

  it('keeps the sheet choices out of the options sent to the main process', () => {
    const options = toOptions(DEFAULT_SETTINGS, DEFAULT_GEOMETRY);
    expect(options).not.toHaveProperty('layout');
    expect(options).not.toHaveProperty('sheetColumns');
    expect(options).not.toHaveProperty('sheetRows');
    expect(options).not.toHaveProperty('sheetMarginMm');
    expect(options).not.toHaveProperty('sheetGapMm');
  });
});

describe('nextToRender', () => {
  const key = renderKey(DEFAULT_SETTINGS, DEFAULT_GEOMETRY);

  it('picks a photo that was never rendered', () => {
    expect(nextToRender([item()], DEFAULT_SETTINGS)?.id).toBe('a');
  });

  it('skips photos that are up to date', () => {
    expect(nextToRender([item({ status: 'done', renderedKey: key })], DEFAULT_SETTINGS)).toBeNull();
  });

  it('does not retry a failed photo until something changes', () => {
    const failed = item({ status: 'error', renderedKey: key, error: 'bad' });
    expect(nextToRender([failed], DEFAULT_SETTINGS)).toBeNull();
    expect(nextToRender([failed], { ...DEFAULT_SETTINGS, dpi: 150 })?.id).toBe('a');
  });

  it('waits while another photo is processing', () => {
    expect(nextToRender([item({ id: 'a', status: 'processing' }), item({ id: 'b' })], DEFAULT_SETTINGS)).toBeNull();
  });

  it('re-renders a photo when its framing changes', () => {
    const done = item({ status: 'done', renderedKey: key, geometry: { ...DEFAULT_GEOMETRY, offsetX: 0.1 } });
    expect(nextToRender([done], DEFAULT_SETTINGS)?.id).toBe('a');
  });
});

describe('settingsFromOptions', () => {
  it('round-trips the settings and drops the framing', () => {
    const settings = { ...DEFAULT_SETTINGS, presetId: 'us', dpi: 600 as const, background: 'light-blue' as const };
    const options = toOptions(settings, { ...DEFAULT_GEOMETRY, zoom: 1.2, rotation: 90 });
    const restored = settingsFromOptions(options, {
      layout: 'a4',
      sheetColumns: 3,
      sheetRows: 2,
      sheetMarginMm: 5,
      sheetGapMm: 1,
    });
    expect(restored).toEqual({
      ...settings,
      layout: 'a4',
      sheetColumns: 3,
      sheetRows: 2,
      sheetMarginMm: 5,
      sheetGapMm: 1,
    });
    expect(restored).not.toHaveProperty('zoom');
  });
});

describe('photoSizeFor', () => {
  it('uses the preset size, or the custom size', () => {
    expect(photoSizeFor(DEFAULT_SETTINGS)).toEqual({ widthMm: 35, heightMm: 45 });
    expect(photoSizeFor({ ...DEFAULT_SETTINGS, presetId: 'us' })).toEqual({ widthMm: 51, heightMm: 51 });
    expect(photoSizeFor({ ...DEFAULT_SETTINGS, presetId: 'custom', customWidthMm: 40, customHeightMm: 50 })).toEqual({
      widthMm: 40,
      heightMm: 50,
    });
  });
});
