import { useCallback, useEffect, useMemo, useState } from 'react';
import { useToast } from '@renderer/contexts/ToastContext';
import { useLogger } from '@renderer/hooks/useLogger';
import type { DndResolvedPath } from '@renderer/hooks/useFileDrop';
import {
  DEFAULT_GEOMETRY,
  DEFAULT_SETTINGS,
  IMAGE_EXTENSIONS,
  MAX_PHOTOS,
  fileNameOf,
  isImagePath,
  nextToRender,
  renderKey,
  toOptions,
} from './photo-queue';
import type { PassportSettings, PhotoGeometry, PhotoItem } from '../types';

/** Pause after the last slider move before a photo is processed again. */
const RENDER_DEBOUNCE_MS = 250;

export function usePassportPhotos() {
  const [items, setItems] = useState<PhotoItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settings, setSettings] = useState<PassportSettings>(DEFAULT_SETTINGS);
  const { showToast } = useToast();
  const log = useLogger('usePassportPhotos');

  // Render queue: one photo at a time, since the models are CPU heavy. Every
  // state change re-runs this, so it keeps going until nothing is stale.
  useEffect(() => {
    const next = nextToRender(items, settings);
    if (!next) return;
    const key = renderKey(settings, next.geometry);
    const options = toOptions(settings, next.geometry);
    const timer = setTimeout(async () => {
      setItems((prev) => prev.map((i) => (i.id === next.id ? { ...i, status: 'processing' } : i)));
      const res = await window.api.passportProcess({
        path: next.path,
        options,
        replaceResultId: next.result?.resultId,
      });
      if (!res.success) {
        log.warn('Processing failed', { code: res.code });
      }
      setItems((prev) =>
        prev.map((i) => {
          if (i.id !== next.id) return i;
          if (!res.success) {
            return { ...i, status: 'error', error: res.error, result: null, renderedKey: key };
          }
          const { success: _success, ...result } = res;
          return { ...i, status: 'done', error: null, result, renderedKey: key };
        }),
      );
    }, RENDER_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [items, settings, log]);

  const addPaths = useCallback(
    (paths: string[]) => {
      const images = paths.filter(isImagePath);
      const skipped = paths.length - images.length;
      if (skipped > 0) {
        showToast(`${skipped} file${skipped === 1 ? '' : 's'} skipped: not a supported image.`, 'info');
      }
      if (images.length === 0) return;
      setItems((prev) => {
        const known = new Set(prev.map((i) => i.path));
        const fresh = images
          .filter((p) => !known.has(p))
          .slice(0, Math.max(0, MAX_PHOTOS - prev.length))
          .map<PhotoItem>((p) => ({
            id: crypto.randomUUID(),
            path: p,
            name: fileNameOf(p),
            geometry: DEFAULT_GEOMETRY,
            status: 'queued',
            result: null,
            error: null,
            renderedKey: null,
          }));
        if (fresh.length === 0) return prev;
        return [...prev, ...fresh];
      });
    },
    [showToast],
  );

  const pickPhotos = useCallback(async () => {
    const result = await window.api.dialogOpenFile({
      title: 'Choose photos',
      multiSelections: true,
      filters: [{ name: 'Images', extensions: IMAGE_EXTENSIONS }],
    });
    if (!result.canceled) addPaths(result.filePaths);
  }, [addPaths]);

  const addDropped = useCallback(
    (dropped: DndResolvedPath[]) => {
      addPaths(dropped.filter((d) => d.exists && d.isFile).map((d) => d.path));
    },
    [addPaths],
  );

  const removePhoto = useCallback((id: string) => {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }, []);

  const clearPhotos = useCallback(() => {
    setItems([]);
    setSelectedId(null);
  }, []);

  const updateSettings = useCallback((patch: Partial<PassportSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateGeometry = useCallback((id: string, patch: Partial<PhotoGeometry>) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, geometry: { ...i.geometry, ...patch } } : i)));
  }, []);

  const resetGeometry = useCallback((id: string) => {
    setItems((prev) => prev.map((i) => (i.id === id ? { ...i, geometry: DEFAULT_GEOMETRY } : i)));
  }, []);

  // Falls back to the first photo when nothing is chosen or the chosen one was removed.
  const selected = useMemo(
    () => items.find((i) => i.id === selectedId) ?? items[0] ?? null,
    [items, selectedId],
  );

  return {
    items,
    selected,
    setSelectedId,
    settings,
    pickPhotos,
    addDropped,
    removePhoto,
    clearPhotos,
    updateSettings,
    updateGeometry,
    resetGeometry,
  };
}
