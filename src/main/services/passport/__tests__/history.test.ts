import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import path from 'path';
import sharp from 'sharp';
import { MAX_HISTORY_ENTRIES, PassportHistory, type HistoryRecordInput } from '../history';

let dir: string;
let history: PassportHistory;
let photo: Buffer;
const warnings: string[] = [];

const options = {
  presetId: 'india',
  customWidthMm: 35,
  customHeightMm: 45,
  background: 'white' as const,
  customBackgroundHex: '#ffffff',
  format: 'jpg' as const,
  dpi: 300 as const,
  brightness: 0,
  contrast: 0,
  saturation: 0,
  rotation: 0 as const,
  straighten: 0,
  zoom: 1,
  offsetX: 0,
  offsetY: 0,
};

function input(over: Partial<HistoryRecordInput> = {}): HistoryRecordInput {
  return {
    sourcePath: '/photos/a.jpg',
    sourceName: 'a.jpg',
    presetLabel: 'India (35 x 45 mm)',
    options,
    widthMm: 35,
    heightMm: 45,
    widthPx: 413,
    heightPx: 531,
    dpi: 300,
    format: 'jpg',
    bytes: photo.byteLength,
    checks: [{ id: 'face', status: 'ok', message: 'One face found.' }],
    photo,
    originalPreview: photo,
    ...over,
  };
}

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'passport-history-'));
  warnings.length = 0;
  history = new PassportHistory(path.join(dir, 'h'), (m) => warnings.push(m));
  photo = await sharp({ create: { width: 413, height: 531, channels: 3, background: '#888' } }).jpeg().toBuffer();
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('PassportHistory', () => {
  it('starts empty', async () => {
    expect(await history.list()).toEqual([]);
  });

  it('records an entry and loads it back', async () => {
    const entry = await history.record(input());
    const items = await history.list();
    expect(items).toHaveLength(1);
    expect(items[0]?.thumbDataUrl.startsWith('data:image/jpeg;base64,')).toBe(true);
    const loaded = await history.load(entry.id);
    expect(loaded.photo.equals(photo)).toBe(true);
    expect(loaded.entry.sourceName).toBe('a.jpg');
  });

  it('replaces the entry when the same source photo is rendered again', async () => {
    const first = await history.record(input());
    const second = await history.record(input({ options: { ...options, dpi: 600 }, dpi: 600 }));
    expect(second.id).toBe(first.id);
    const items = await history.list();
    expect(items).toHaveLength(1);
    expect(items[0]?.dpi).toBe(600);
  });

  it('removes the old photo file when the format changes', async () => {
    const first = await history.record(input());
    await history.record(input({ format: 'png', options: { ...options, format: 'png' } }));
    const files = readdirSync(path.join(dir, 'h'));
    expect(files).toContain(`${first.id}.png`);
    expect(files).not.toContain(`${first.id}.jpg`);
  });

  it('lists the newest first', async () => {
    await history.record(input({ sourcePath: '/photos/old.jpg', sourceName: 'old.jpg' }));
    await new Promise((r) => setTimeout(r, 5));
    await history.record(input({ sourcePath: '/photos/new.jpg', sourceName: 'new.jpg' }));
    expect((await history.list()).map((i) => i.sourceName)).toEqual(['new.jpg', 'old.jpg']);
  });

  it('deletes one entry and its files', async () => {
    const a = await history.record(input());
    await history.record(input({ sourcePath: '/photos/b.jpg', sourceName: 'b.jpg' }));
    await history.remove(a.id);
    expect((await history.list()).map((i) => i.sourceName)).toEqual(['b.jpg']);
    expect(readdirSync(path.join(dir, 'h')).some((f) => f.startsWith(a.id))).toBe(false);
    await expect(history.load(a.id)).rejects.toThrow('History entry not found');
  });

  it('clears everything', async () => {
    await history.record(input());
    await history.record(input({ sourcePath: '/photos/b.jpg', sourceName: 'b.jpg' }));
    expect(await history.clear()).toBe(2);
    expect(await history.list()).toEqual([]);
  });

  it('keeps only the newest entries', async () => {
    for (let i = 0; i < MAX_HISTORY_ENTRIES + 3; i++) {
      await history.record(input({ sourcePath: `/photos/${i}.jpg`, sourceName: `${i}.jpg` }));
    }
    const items = await history.list();
    expect(items).toHaveLength(MAX_HISTORY_ENTRIES);
    expect(items.some((i) => i.sourceName === '0.jpg')).toBe(false);
  }, 60000);

  it('survives concurrent writes', async () => {
    await Promise.all(
      [1, 2, 3, 4].map((n) => history.record(input({ sourcePath: `/photos/${n}.jpg`, sourceName: `${n}.jpg` }))),
    );
    expect(await history.list()).toHaveLength(4);
  });

  it('starts empty and warns when the index is corrupt', async () => {
    await history.record(input());
    writeFileSync(path.join(dir, 'h', 'index.json'), '{not json');
    expect(await history.list()).toEqual([]);
    expect(warnings.length).toBeGreaterThan(0);
  });

  it('skips entries whose files are missing', async () => {
    const entry = await history.record(input());
    rmSync(path.join(dir, 'h', `${entry.id}-thumb.jpg`));
    expect(await history.list()).toEqual([]);
  });
});
