import { useCallback, useState } from 'react';
import { useToast } from '@renderer/contexts/ToastContext';
import type { SheetLayout } from '@shared/passport/presets';

/** Photos per row and rows on a sheet (0 means as many as fit), plus spacing in millimetres. */
export interface SheetGrid {
  columns: number;
  rows: number;
  marginMm: number;
  gapMm: number;
}

export type OutputBusy = 'save' | 'save-all' | 'print' | null;

/** Saving and printing finished photos, for fresh results and for history alike. */
export function usePassportOutput() {
  const [busy, setBusy] = useState<OutputBusy>(null);
  const { showToast } = useToast();

  const save = useCallback(
    async (resultId: string, layout: SheetLayout, grid: SheetGrid) => {
      setBusy('save');
      try {
        const res = await window.api.passportSave({ resultId, layout, ...grid });
        if (res.success) showToast(`Saved to ${res.path}`, 'success');
        else if (!res.canceled) showToast(`Save failed: ${res.error ?? 'unknown error'}`, 'error');
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );

  const saveAll = useCallback(
    async (resultIds: string[]) => {
      if (resultIds.length === 0) return;
      setBusy('save-all');
      try {
        const res = await window.api.passportSaveAll({ resultIds, layout: 'single' });
        if (res.success) {
          showToast(`Saved ${res.saved} photo${res.saved === 1 ? '' : 's'} to ${res.directory}`, 'success');
        } else if (!res.canceled) {
          showToast(`Save failed: ${res.error ?? 'unknown error'}`, 'error');
        }
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );

  const print = useCallback(
    async (resultId: string, layout: SheetLayout, grid: SheetGrid) => {
      setBusy('print');
      try {
        const res = await window.api.passportPrint({ resultId, layout, ...grid });
        if (!res.success && !res.canceled) showToast(`Print failed: ${res.error ?? 'unknown error'}`, 'error');
      } finally {
        setBusy(null);
      }
    },
    [showToast],
  );

  return { busy, save, saveAll, print };
}
