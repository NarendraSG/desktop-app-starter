import { app, BrowserWindow } from 'electron';
import { promises as fsp } from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { logEngine } from '../../../logging';

const log = logEngine.createLogger('PassportPrint');

export interface PrintSheetInput {
  buffer: Buffer;
  format: 'jpg' | 'png';
  /** Sheet size as it will sit on the paper, in millimetres. */
  widthMm: number;
  heightMm: number;
}

export type PrintOutcome = { success: true } | { success: false; canceled: boolean; reason?: string };

/**
 * Opens the OS print dialog for a sheet image at its real size. The image goes
 * to a temporary page loaded in an invisible, sandboxed window that is
 * destroyed as soon as printing ends.
 */
export async function printSheet(input: PrintSheetInput): Promise<PrintOutcome> {
  const dir = path.join(app.getPath('temp'), `passport-print-${randomUUID()}`);
  const imageName = `sheet.${input.format}`;
  const w = input.widthMm;
  const h = input.heightMm;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page { size: ${w}mm ${h}mm; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
img { display: block; width: ${w}mm; height: ${h}mm; }
</style></head><body><img id="sheet" src="${imageName}"></body></html>`;

  let win: BrowserWindow | null = null;
  try {
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(path.join(dir, imageName), input.buffer);
    await fsp.writeFile(path.join(dir, 'sheet.html'), html, 'utf8');

    win = new BrowserWindow({
      show: false,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true },
    });
    await win.loadFile(path.join(dir, 'sheet.html'));
    await win.webContents.executeJavaScript(
      "document.getElementById('sheet').decode().then(() => true)",
    );

    const printing = win;
    return await new Promise<PrintOutcome>((resolve) => {
      printing.webContents.print(
        {
          silent: false,
          printBackground: true,
          margins: { marginType: 'none' },
          landscape: w > h,
          pageSize: {
            width: Math.round(Math.min(w, h) * 1000),
            height: Math.round(Math.max(w, h) * 1000),
          },
        },
        (success, failureReason) => {
          if (success) {
            resolve({ success: true });
          } else {
            // Electron reports a dismissed dialog as a failure with this reason.
            const canceled = /cancel/i.test(failureReason);
            if (!canceled) log.error('print failed', new Error(failureReason));
            resolve({ success: false, canceled, reason: failureReason });
          }
        },
      );
    });
  } finally {
    if (win && !win.isDestroyed()) win.destroy();
    await fsp.rm(dir, { recursive: true, force: true }).catch((err: unknown) => {
      log.warn('Could not remove temporary print folder', { error: String(err) });
    });
  }
}
