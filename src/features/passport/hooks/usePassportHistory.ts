import { useCallback, useState } from 'react';
import { useToast } from '@renderer/contexts/ToastContext';
import { useConfirm } from '@renderer/contexts/DialogContext';
import type { PassportHistoryEntry, PassportHistoryItem } from '@shared/ipc/types';
import type { ProcessedPhoto } from '../types';

export interface HistoryDetail {
  entry: PassportHistoryEntry;
  result: ProcessedPhoto;
}

export function usePassportHistory() {
  const [items, setItems] = useState<PassportHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<HistoryDetail | null>(null);
  const { showToast } = useToast();
  const confirm = useConfirm();

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await window.api.passportHistoryList();
      if (res.success) setItems(res.items);
      else showToast(`Could not load history: ${res.error}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const open = useCallback(
    async (id: string) => {
      const res = await window.api.passportHistoryOpen({ id });
      if (!res.success) {
        showToast(`Could not open this entry: ${res.error}`, 'error');
        return;
      }
      setDetail({
        entry: res.entry,
        result: {
          resultId: res.resultId,
          dataUrl: res.dataUrl,
          originalDataUrl: res.originalDataUrl,
          widthPx: res.entry.widthPx,
          heightPx: res.entry.heightPx,
          widthMm: res.entry.widthMm,
          heightMm: res.entry.heightMm,
          bytes: res.entry.bytes,
          checks: res.entry.checks,
        },
      });
    },
    [showToast],
  );

  const closeDetail = useCallback(() => setDetail(null), []);

  const remove = useCallback(
    async (id: string) => {
      const ok = await confirm({
        title: 'Delete this entry?',
        message: 'The saved photo is removed from the history. Files you already saved elsewhere are not touched.',
        confirmLabel: 'Delete',
        intent: 'danger',
      });
      if (!ok) return;
      const res = await window.api.passportHistoryDelete({ id });
      if (!res.success) {
        showToast(`Delete failed: ${res.error}`, 'error');
        return;
      }
      setDetail((current) => (current?.entry.id === id ? null : current));
      await refresh();
    },
    [confirm, refresh, showToast],
  );

  const clear = useCallback(async () => {
    const ok = await confirm({
      title: 'Clear the whole history?',
      message: 'All saved photos and their original previews are removed from this computer.',
      confirmLabel: 'Clear history',
      intent: 'danger',
    });
    if (!ok) return;
    const res = await window.api.passportHistoryClear();
    if (!res.success) {
      showToast(`Clear failed: ${res.error}`, 'error');
      return;
    }
    setDetail(null);
    await refresh();
  }, [confirm, refresh, showToast]);

  return { items, loading, detail, refresh, open, closeDetail, remove, clear };
}
