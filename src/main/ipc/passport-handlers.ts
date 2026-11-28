import { BrowserWindow } from 'electron';
import { logEngine } from '../../logging';
import { passportService } from '../services/passport-service';
import { toIpcError } from './error-utils';
import {
  passportHistoryDeleteRequestSchema,
  passportHistoryOpenRequestSchema,
  passportPrintRequestSchema,
  passportProcessRequestSchema,
  passportSaveAllRequestSchema,
  passportSaveRequestSchema,
} from '@shared/validation/passport-schema';
import type {
  PassportHistoryClearResponse,
  PassportHistoryDeleteRequest,
  PassportHistoryDeleteResponse,
  PassportHistoryListResponse,
  PassportHistoryOpenRequest,
  PassportHistoryOpenResponse,
  PassportPrintRequest,
  PassportPrintResponse,
  PassportProcessRequest,
  PassportProcessResponse,
  PassportSaveAllRequest,
  PassportSaveAllResponse,
  PassportSaveRequest,
  PassportSaveResponse,
} from '@shared/ipc/passport-types';

const log = logEngine.createLogger('PassportHandlers');

export async function handlePassportProcess(
  _event: Electron.IpcMainInvokeEvent,
  data: PassportProcessRequest,
): Promise<PassportProcessResponse> {
  try {
    const parsed = passportProcessRequestSchema.parse(data);
    return await passportService.process(parsed.path, parsed.options, parsed.replaceResultId);
  } catch (err) {
    log.error('handlePassportProcess failed', err);
    return { success: false, ...toIpcError(err) };
  }
}

export async function handlePassportSave(
  event: Electron.IpcMainInvokeEvent,
  data: PassportSaveRequest,
): Promise<PassportSaveResponse> {
  try {
    const parsed = passportSaveRequestSchema.parse(data);
    const parent = BrowserWindow.fromWebContents(event.sender);
    const savedPath = await passportService.save(
      parsed.resultId,
      parsed.layout,
      { columns: parsed.columns, rows: parsed.rows, marginMm: parsed.marginMm, gapMm: parsed.gapMm },
      parent,
    );
    return savedPath ? { success: true, path: savedPath } : { success: false, canceled: true };
  } catch (err) {
    log.error('handlePassportSave failed', err);
    return { success: false, ...toIpcError(err) };
  }
}

export async function handlePassportSaveAll(
  event: Electron.IpcMainInvokeEvent,
  data: PassportSaveAllRequest,
): Promise<PassportSaveAllResponse> {
  try {
    const parsed = passportSaveAllRequestSchema.parse(data);
    const parent = BrowserWindow.fromWebContents(event.sender);
    const saved = await passportService.saveAll(parsed.resultIds, parsed.layout, parent);
    return saved ? { success: true, ...saved } : { success: false, canceled: true };
  } catch (err) {
    log.error('handlePassportSaveAll failed', err);
    return { success: false, ...toIpcError(err) };
  }
}

export async function handlePassportPrint(
  _event: Electron.IpcMainInvokeEvent,
  data: PassportPrintRequest,
): Promise<PassportPrintResponse> {
  try {
    const parsed = passportPrintRequestSchema.parse(data);
    const outcome = await passportService.print(parsed.resultId, parsed.layout, {
      columns: parsed.columns,
      rows: parsed.rows,
      marginMm: parsed.marginMm,
      gapMm: parsed.gapMm,
    });
    return outcome.canceled ? { success: false, canceled: true } : { success: true };
  } catch (err) {
    log.error('handlePassportPrint failed', err);
    return { success: false, ...toIpcError(err) };
  }
}

export async function handlePassportHistoryList(): Promise<PassportHistoryListResponse> {
  try {
    return { success: true, items: await passportService.listHistory() };
  } catch (err) {
    log.error('handlePassportHistoryList failed', err);
    return { success: false, ...toIpcError(err) };
  }
}

export async function handlePassportHistoryOpen(
  _event: Electron.IpcMainInvokeEvent,
  data: PassportHistoryOpenRequest,
): Promise<PassportHistoryOpenResponse> {
  try {
    const parsed = passportHistoryOpenRequestSchema.parse(data);
    return await passportService.openHistory(parsed.id);
  } catch (err) {
    log.error('handlePassportHistoryOpen failed', err);
    return { success: false, ...toIpcError(err) };
  }
}

export async function handlePassportHistoryDelete(
  _event: Electron.IpcMainInvokeEvent,
  data: PassportHistoryDeleteRequest,
): Promise<PassportHistoryDeleteResponse> {
  try {
    const parsed = passportHistoryDeleteRequestSchema.parse(data);
    await passportService.deleteHistory(parsed.id);
    return { success: true };
  } catch (err) {
    log.error('handlePassportHistoryDelete failed', err);
    return { success: false, ...toIpcError(err) };
  }
}

export async function handlePassportHistoryClear(): Promise<PassportHistoryClearResponse> {
  try {
    return { success: true, removed: await passportService.clearHistory() };
  } catch (err) {
    log.error('handlePassportHistoryClear failed', err);
    return { success: false, ...toIpcError(err) };
  }
}
