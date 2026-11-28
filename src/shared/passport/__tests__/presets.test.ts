import { describe, expect, it } from 'vitest';
import { DEFAULT_PRESET_ID, PASSPORT_PRESETS, findPreset, mmToPx } from '../presets';
import { passportOptionsSchema } from '@shared/validation/passport-schema';

const options = {
  presetId: 'india',
  customWidthMm: 35,
  customHeightMm: 45,
  background: 'white',
  customBackgroundHex: '#ffffff',
  format: 'jpg',
  dpi: 300,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  rotation: 0,
  straighten: 0,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
};

describe('presets', () => {
  it('defaults to India', () => {
    expect(DEFAULT_PRESET_ID).toBe('india');
    expect(findPreset('india')).toMatchObject({ widthMm: 35, heightMm: 45 });
  });

  it('has a sane head range for every preset', () => {
    for (const p of PASSPORT_PRESETS) {
      expect(p.headMinMm).toBeLessThan(p.headMaxMm);
      expect(p.headMaxMm).toBeLessThan(p.heightMm);
    }
  });

  it('converts millimetres to pixels', () => {
    expect(mmToPx(35, 300)).toBe(413);
    expect(mmToPx(45, 300)).toBe(531);
    expect(mmToPx(51, 300)).toBe(602);
  });
});

describe('passportOptionsSchema', () => {
  it('accepts the defaults', () => {
    expect(passportOptionsSchema.safeParse(options).success).toBe(true);
  });

  it.each([
    ['unknown preset', { presetId: 'mars' }],
    ['unsupported dpi', { dpi: 72 }],
    ['bad hex colour', { customBackgroundHex: 'blue' }],
    ['oversized custom width', { customWidthMm: 5000 }],
    ['rotation that is not a quarter turn', { rotation: 45 }],
    ['zoom out of range', { zoom: 5 }],
  ])('rejects %s', (_label, patch) => {
    expect(passportOptionsSchema.safeParse({ ...options, ...patch }).success).toBe(false);
  });
});
