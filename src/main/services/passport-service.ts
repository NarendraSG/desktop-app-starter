import { app, dialog, type BrowserWindow } from 'electron';
import { promises as fsp } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { logEngine } from '../../logging';
import { fsService } from './fs-service';
import { PassportHistory } from './passport/history';
import { ModelRuntime } from './passport/ml';
import { PassportPipeline, type RenderedPassport } from './passport/pipeline';
import { buildSheet, type SheetGrid } from './passport/sheet';
import { printSheet } from './passport/print';
import type {
  PassportHistoryItem,
  PassportHistoryOpenResponse,
  PassportOptions,
  PassportProcessResponse,
} from '@shared/ipc/passport-types';
import { CUSTOM_PRESET_ID, findPreset, type SheetLayout } from '@shared/passport/presets';

const log = logEngine.createLogger('PassportService');

const MAX_SOURCE_BYTES = 100 * 1024 * 1024;
const MAX_STORED_RESULTS = 32;

interface StoredResult {
  photo: RenderedPassport;
  sourceName: string;
}

const MIME: Record<'jpg' | 'png', string> = { jpg: 'image/jpeg', png: 'image/png' };
const jpegDataUrl = (buffer: Buffer) => `data:image/jpeg;base64,${buffer.toString('base64')}`;

function presetLabel(options: PassportOptions): string {
  if (options.presetId === CUSTOM_PRESET_ID) {
    return `Custom (${options.customWidthMm} x ${options.customHeightMm} mm)`;
  }
  return findPreset(options.presetId)?.label ?? options.presetId;
}

function modelsDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'models')
    : path.join(app.getAppPath(), 'resources', 'models');
}

function fileName(stored: StoredResult, layout: SheetLayout): string {
  const base = path.parse(stored.sourceName).name || 'photo';
  const suffix = layout === 'single' ? 'passport' : `passport-sheet-${layout}`;
  return `${base}-${suffix}.${stored.photo.format}`;
}

class PassportService {
  private pipeline: PassportPipeline | null = null;
  private readonly results = new Map<string, StoredResult>();
  private history: PassportHistory | null = null;

  private getHistory(): PassportHistory {
    this.history ??= new PassportHistory(path.join(app.getPath('userData'), 'passport-history'), (message, err) =>
      log.warn(message, { error: String(err) }),
    );
    return this.history;
  }

  private storeResult(stored: StoredResult): string {
    const resultId = randomUUID();
    this.results.set(resultId, stored);
    while (this.results.size > MAX_STORED_RESULTS) {
      const oldest = this.results.keys().next().value;
      if (oldest === undefined) break;
      this.results.delete(oldest);
    }
    return resultId;
  }

  private getPipeline(): PassportPipeline {
    this.pipeline ??= new PassportPipeline(new ModelRuntime(modelsDir()));
    return this.pipeline;
  }

  private getResult(resultId: string): StoredResult {
    const stored = this.results.get(resultId);
    if (!stored) throw new Error('Result expired, process the photo again');
    return stored;
  }

  /** Bytes to save or print: the photo itself, or a sheet of copies. */
  private async outputFor(stored: StoredResult, layout: SheetLayout, grid: SheetGrid = {}): Promise<Buffer> {
    if (layout === 'single') return stored.photo.buffer;
    return (await buildSheet(stored.photo, layout, grid)).buffer;
  }

  async process(
    sourcePath: string,
    options: PassportOptions,
    replaceResultId?: string,
  ): Promise<Extract<PassportProcessResponse, { success: true }>> {
    const real = await fsp.realpath(path.resolve(sourcePath));
    if (!fsService.isAllowed(real)) {
      throw new Error('Path is outside the allow-list');
    }
    const stat = await fsp.stat(real);
    if (!stat.isFile()) throw new Error('Not a regular file');
    if (stat.size > MAX_SOURCE_BYTES) throw new Error('Image is too large');

    const photo = await this.getPipeline().render(real, options);

    if (replaceResultId) this.results.delete(replaceResultId);
    const resultId = this.storeResult({ photo, sourceName: path.basename(real) });

    try {
      await this.getHistory().record({
        sourcePath: real,
        sourceName: path.basename(real),
        presetLabel: presetLabel(options),
        options,
        widthMm: photo.widthMm,
        heightMm: photo.heightMm,
        widthPx: photo.widthPx,
        heightPx: photo.heightPx,
        dpi: photo.dpi,
        format: photo.format,
        bytes: photo.buffer.byteLength,
        checks: photo.checks,
        photo: photo.buffer,
        originalPreview: photo.originalPreview,
      });
    } catch (err) {
      // History is a convenience; a failure here must not lose the finished photo.
      log.error('Could not record history', err);
    }

    log.info('Passport photo rendered', {
      preset: options.presetId,
      dpi: options.dpi,
      format: options.format,
      checks: photo.checks.filter((c) => c.status !== 'ok').map((c) => c.id),
    });

    return {
      success: true,
      resultId,
      dataUrl: `data:${MIME[photo.format]};base64,${photo.buffer.toString('base64')}`,
      originalDataUrl: jpegDataUrl(photo.originalPreview),
      widthPx: photo.widthPx,
      heightPx: photo.heightPx,
      widthMm: photo.widthMm,
      heightMm: photo.heightMm,
      bytes: photo.buffer.byteLength,
      checks: photo.checks,
    };
  }

  listHistory(): Promise<PassportHistoryItem[]> {
    return this.getHistory().list();
  }

  /** Loads a stored photo and registers it so it can be saved or printed like a fresh one. */
  async openHistory(id: string): Promise<Extract<PassportHistoryOpenResponse, { success: true }>> {
    const { entry, photo, originalPreview } = await this.getHistory().load(id);
    const rendered: RenderedPassport = {
      buffer: photo,
      widthPx: entry.widthPx,
      heightPx: entry.heightPx,
      widthMm: entry.widthMm,
      heightMm: entry.heightMm,
      dpi: entry.dpi,
      format: entry.format,
      checks: entry.checks,
      originalPreview,
    };
    const resultId = this.storeResult({ photo: rendered, sourceName: entry.sourceName });
    return {
      success: true,
      entry,
      resultId,
      dataUrl: `data:${MIME[entry.format]};base64,${photo.toString('base64')}`,
      originalDataUrl: jpegDataUrl(originalPreview),
    };
  }

  deleteHistory(id: string): Promise<void> {
    return this.getHistory().remove(id);
  }

  clearHistory(): Promise<number> {
    return this.getHistory().clear();
  }

  /** Asks where to save, then writes. Returns null when the user cancels. */
  async save(
    resultId: string,
    layout: SheetLayout,
    grid: SheetGrid,
    parent: BrowserWindow | null,
  ): Promise<string | null> {
    const stored = this.getResult(resultId);
    const bytes = await this.outputFor(stored, layout, grid);
    const options: Electron.SaveDialogOptions = {
      title: layout === 'single' ? 'Save passport photo' : 'Save photo sheet',
      defaultPath: path.join(app.getPath('pictures'), fileName(stored, layout)),
      filters: [
        stored.photo.format === 'png'
          ? { name: 'PNG image', extensions: ['png'] }
          : { name: 'JPEG image', extensions: ['jpg', 'jpeg'] },
      ],
    };
    const picked = parent ? await dialog.showSaveDialog(parent, options) : await dialog.showSaveDialog(options);
    if (picked.canceled || !picked.filePath) return null;

    fsService.bless(picked.filePath);
    if (!fsService.isAllowed(picked.filePath)) throw new Error('Path is outside the allow-list');
    await fsp.writeFile(picked.filePath, bytes);
    return picked.filePath;
  }

  /** Asks for a folder, then writes every result into it. Returns null when the user cancels. */
  async saveAll(
    resultIds: string[],
    layout: SheetLayout,
    parent: BrowserWindow | null,
  ): Promise<{ directory: string; saved: number } | null> {
    const stored = resultIds.map((id) => this.getResult(id));
    const options: Electron.OpenDialogOptions = {
      title: 'Choose a folder for the photos',
      properties: ['openDirectory', 'createDirectory'],
    };
    const picked = parent ? await dialog.showOpenDialog(parent, options) : await dialog.showOpenDialog(options);
    const directory = picked.filePaths[0];
    if (picked.canceled || !directory) return null;

    fsService.bless(directory);
    let saved = 0;
    for (const item of stored) {
      const bytes = await this.outputFor(item, layout);
      const parsed = path.parse(fileName(item, layout));
      for (let attempt = 1; attempt < 1000; attempt++) {
        const name = attempt === 1 ? parsed.base : `${parsed.name}-${attempt}${parsed.ext}`;
        const target = path.join(directory, name);
        if (!fsService.isAllowed(target)) throw new Error('Path is outside the allow-list');
        try {
          await fsp.writeFile(target, bytes, { flag: 'wx' });
          saved++;
          break;
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
        }
      }
    }
    return { directory, saved };
  }

  async print(resultId: string, layout: SheetLayout, grid: SheetGrid): Promise<{ canceled: boolean }> {
    const stored = this.getResult(resultId);
    const sheet = await buildSheet(stored.photo, layout, grid);
    const outcome = await printSheet({
      buffer: sheet.buffer,
      format: stored.photo.format,
      widthMm: sheet.layout.widthMm,
      heightMm: sheet.layout.heightMm,
    });
    if (outcome.success) return { canceled: false };
    if (outcome.canceled) return { canceled: true };
    throw new Error('Printing failed');
  }
}

export const passportService = new PassportService();
