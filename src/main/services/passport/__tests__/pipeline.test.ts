import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import sharp from 'sharp';
import { ModelRuntime } from '../ml';
import { PassportPipeline } from '../pipeline';
import { buildSheet } from '../sheet';
import type { PassportOptions } from '@shared/ipc/passport-types';

const options: PassportOptions = {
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

let dir: string;
let imagePath: string;
const pipeline = new PassportPipeline(new ModelRuntime(path.resolve('resources/models')));

beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'passport-test-'));
  imagePath = path.join(dir, 'blank.jpg');
  // A flat grey image: it contains no face, so this exercises the fallback path.
  await sharp({ create: { width: 1200, height: 1600, channels: 3, background: { r: 120, g: 130, b: 140 } } })
    .jpeg()
    .toFile(imagePath);
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('PassportPipeline (no face in the photo)', () => {
  it('outputs the exact pixel size and DPI of the preset', async () => {
    const out = await pipeline.render(imagePath, options);
    const meta = await sharp(out.buffer).metadata();
    expect(meta.format).toBe('jpeg');
    expect(meta.width).toBe(413);
    expect(meta.height).toBe(531);
    expect(meta.density).toBe(300);
    expect(out.checks.find((c) => c.id === 'face')?.status).toBe('error');
  }, 60000);

  it('honours PNG output, DPI and a custom size', async () => {
    const out = await pipeline.render(imagePath, {
      ...options,
      format: 'png',
      dpi: 150,
      presetId: 'custom',
      customWidthMm: 40,
      customHeightMm: 50,
      background: 'light-blue',
      rotation: 90,
      straighten: 3,
    });
    const meta = await sharp(out.buffer).metadata();
    expect(meta.format).toBe('png');
    expect(meta.width).toBe(236);
    expect(meta.height).toBe(295);
    expect(meta.density).toBe(150);
  }, 60000);

  it('rejects a file that is not an image', async () => {
    const bad = path.join(dir, 'bad.jpg');
    await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } }).toFile(path.join(dir, 'x.png'));
    const { writeFileSync } = await import('fs');
    writeFileSync(bad, 'this is not an image');
    await expect(pipeline.render(bad, options)).rejects.toThrow('Unsupported or corrupt image');
  }, 60000);
});

describe('buildSheet', () => {
  it('tiles copies on a 4 x 6 in sheet at the photo DPI', async () => {
    const photo = await pipeline.render(imagePath, options);
    const sheet = await buildSheet(photo, '4x6');
    const meta = await sharp(sheet.buffer).metadata();
    expect(sheet.layout.count).toBe(8);
    expect(meta.width).toBe(1800);
    expect(meta.height).toBe(1200);
    expect(meta.density).toBe(300);
  }, 60000);
});
