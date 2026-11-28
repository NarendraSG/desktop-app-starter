import { promises as fsp } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import sharp from 'sharp';
import { passportHistoryIndexSchema } from '@shared/validation/passport-schema';
import type { PassportHistoryEntry, PassportHistoryItem } from '@shared/ipc/passport-types';

export const MAX_HISTORY_ENTRIES = 50;
const INDEX_FILE = 'index.json';
const THUMB_SIDE = 200;

export type HistoryRecordInput = Omit<PassportHistoryEntry, 'id' | 'updatedAt'> & {
  photo: Buffer;
  originalPreview: Buffer;
};

export interface LoadedHistoryEntry {
  entry: PassportHistoryEntry;
  photo: Buffer;
  originalPreview: Buffer;
}

/**
 * Keeps finished passport photos on disk so they can be opened later. One entry
 * per source photo: rendering the same photo again replaces its entry. Holds no
 * Electron imports so it can be tested against a temporary folder.
 */
export class PassportHistory {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly dir: string,
    private readonly onWarn: (message: string, err: unknown) => void = () => undefined,
  ) {}

  /** Runs operations one at a time so concurrent writes cannot corrupt the index. */
  private serial<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private file(id: string, kind: 'original' | 'thumb' | 'photo', format?: 'jpg' | 'png'): string {
    const name = kind === 'photo' ? `${id}.${format}` : `${id}-${kind}.jpg`;
    return path.join(this.dir, name);
  }

  private async readIndex(): Promise<PassportHistoryEntry[]> {
    let raw: string;
    try {
      raw = await fsp.readFile(path.join(this.dir, INDEX_FILE), 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw err;
    }
    try {
      const parsed = passportHistoryIndexSchema.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data.entries;
      this.onWarn('History index did not match the expected shape; starting empty', parsed.error);
    } catch (err) {
      this.onWarn('History index could not be parsed; starting empty', err);
    }
    return [];
  }

  private async writeIndex(entries: PassportHistoryEntry[]): Promise<void> {
    await fsp.mkdir(this.dir, { recursive: true });
    const target = path.join(this.dir, INDEX_FILE);
    const temp = `${target}.${randomUUID()}.tmp`;
    await fsp.writeFile(temp, JSON.stringify({ version: 1, entries }), 'utf8');
    await fsp.rename(temp, target);
  }

  private async removeFiles(entry: PassportHistoryEntry): Promise<void> {
    await Promise.all(
      [
        this.file(entry.id, 'photo', entry.format),
        this.file(entry.id, 'original'),
        this.file(entry.id, 'thumb'),
      ].map((f) => fsp.rm(f, { force: true })),
    );
  }

  record(input: HistoryRecordInput): Promise<PassportHistoryEntry> {
    return this.serial(async () => {
      const { photo, originalPreview, ...meta } = input;
      const entries = await this.readIndex();
      const previous = entries.find((e) => e.sourcePath === meta.sourcePath);
      const entry: PassportHistoryEntry = { ...meta, id: previous?.id ?? randomUUID(), updatedAt: Date.now() };

      await fsp.mkdir(this.dir, { recursive: true });
      if (previous && previous.format !== entry.format) {
        await fsp.rm(this.file(previous.id, 'photo', previous.format), { force: true });
      }
      const thumb = await sharp(photo)
        .resize(THUMB_SIDE, THUMB_SIDE, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 80 })
        .toBuffer();
      await Promise.all([
        fsp.writeFile(this.file(entry.id, 'photo', entry.format), photo),
        fsp.writeFile(this.file(entry.id, 'original'), originalPreview),
        fsp.writeFile(this.file(entry.id, 'thumb'), thumb),
      ]);

      const next = [entry, ...entries.filter((e) => e.id !== entry.id)];
      const evicted = next.splice(MAX_HISTORY_ENTRIES);
      await this.writeIndex(next);
      await Promise.all(evicted.map((e) => this.removeFiles(e)));
      return entry;
    });
  }

  list(): Promise<PassportHistoryItem[]> {
    return this.serial(async () => {
      const entries = (await this.readIndex()).sort((a, b) => b.updatedAt - a.updatedAt);
      const items: PassportHistoryItem[] = [];
      for (const entry of entries) {
        try {
          const thumb = await fsp.readFile(this.file(entry.id, 'thumb'));
          items.push({ ...entry, thumbDataUrl: `data:image/jpeg;base64,${thumb.toString('base64')}` });
        } catch (err) {
          this.onWarn('History entry skipped: its files are missing', err);
        }
      }
      return items;
    });
  }

  load(id: string): Promise<LoadedHistoryEntry> {
    return this.serial(async () => {
      const entry = (await this.readIndex()).find((e) => e.id === id);
      if (!entry) throw new Error('History entry not found');
      const [photo, originalPreview] = await Promise.all([
        fsp.readFile(this.file(id, 'photo', entry.format)),
        fsp.readFile(this.file(id, 'original')),
      ]);
      return { entry, photo, originalPreview };
    });
  }

  remove(id: string): Promise<void> {
    return this.serial(async () => {
      const entries = await this.readIndex();
      const target = entries.find((e) => e.id === id);
      if (!target) return;
      await this.writeIndex(entries.filter((e) => e.id !== id));
      await this.removeFiles(target);
    });
  }

  clear(): Promise<number> {
    return this.serial(async () => {
      const entries = await this.readIndex();
      await this.writeIndex([]);
      await Promise.all(entries.map((e) => this.removeFiles(e)));
      return entries.length;
    });
  }
}
