import { useState } from 'react';
import { History, ImagePlus, Trash2, Upload } from 'lucide-react';
import { Button } from '@shared/components';
import { Icon } from '@renderer/components/Icon';
import { useFileDrop } from '@renderer/hooks/useFileDrop';
import type { PassportHistoryEntry } from '@shared/ipc/types';
import { usePassportHistory } from '../hooks/usePassportHistory';
import { usePassportOutput } from '../hooks/usePassportOutput';
import { usePassportPhotos } from '../hooks/usePassportPhotos';
import { settingsFromOptions } from '../hooks/photo-queue';
import { AdjustPanel } from './AdjustPanel';
import { HistoryView } from './HistoryView';
import { PhotoStrip } from './PhotoStrip';
import { ResultView } from './ResultView';
import { SettingsPanel } from './SettingsPanel';

type View = 'edit' | 'history';

export function PassportScreen() {
  const [view, setView] = useState<View>('edit');
  const photos = usePassportPhotos();
  const output = usePassportOutput();
  const history = usePassportHistory();
  const { items, selected } = photos;
  const grid = {
    columns: photos.settings.sheetColumns,
    rows: photos.settings.sheetRows,
    marginMm: photos.settings.sheetMarginMm,
    gapMm: photos.settings.sheetGapMm,
  };
  const { isDragOver, bind } = useFileDrop({
    onDrop: (dropped) => {
      setView('edit');
      photos.addDropped(dropped);
    },
  });

  const showHistory = () => {
    setView('history');
    void history.refresh();
  };

  const applyHistorySettings = (entry: PassportHistoryEntry) => {
    photos.updateSettings(settingsFromOptions(entry.options, {
        layout: photos.settings.layout,
        sheetColumns: photos.settings.sheetColumns,
        sheetRows: photos.settings.sheetRows,
        sheetMarginMm: photos.settings.sheetMarginMm,
        sheetGapMm: photos.settings.sheetGapMm,
      }));
    setView('edit');
  };

  return (
    <div className="flex flex-col h-full" {...bind}>
      <div
        className="flex items-center justify-between h-[40px] px-3 bg-app-surface shrink-0"
        style={{ borderBottom: '0.5px solid var(--color-border)' }}
      >
        <div className="flex items-center gap-3">
          <span className="text-[13px] font-medium text-text-secondary">Passport Photo</span>
          <div className="flex gap-1" role="tablist" aria-label="View">
            <Button variant={view === 'edit' ? 'primary' : 'secondary'} role="tab" aria-selected={view === 'edit'} onClick={() => setView('edit')}>
              Edit
            </Button>
            <Button variant={view === 'history' ? 'primary' : 'secondary'} role="tab" aria-selected={view === 'history'} onClick={showHistory}>
              <Icon icon={History} size={13} className="mr-1" />
              History
            </Button>
          </div>
        </div>
        {view === 'edit' && (
          <div className="flex gap-2">
            {items.length > 0 && (
              <Button variant="secondary" onClick={photos.clearPhotos}>
                <Icon icon={Trash2} size={13} className="mr-1" />
                Clear
              </Button>
            )}
            <Button variant="primary" onClick={() => void photos.pickPhotos()}>
              <Icon icon={ImagePlus} size={13} className="mr-1" />
              {items.length > 0 ? 'Add photos' : 'Choose photos'}
            </Button>
          </div>
        )}
      </div>

      {view === 'history' ? (
        <HistoryView
          items={history.items}
          loading={history.loading}
          detail={history.detail}
          layout={photos.settings.layout}
          grid={grid}
          busy={output.busy}
          onOpen={(id) => void history.open(id)}
          onBack={history.closeDetail}
          onDelete={(id) => void history.remove(id)}
          onClear={() => void history.clear()}
          onApplySettings={applyHistorySettings}
          onSave={(resultId, layout) => void output.save(resultId, layout, grid)}
          onPrint={(resultId, layout) => void output.print(resultId, layout, grid)}
        />
      ) : (
        <div className="flex flex-1 min-h-0">
          <div className="flex flex-col flex-1 min-w-0">
            {items.length > 1 && (
              <PhotoStrip
                items={items}
                selectedId={selected?.id ?? null}
                onSelect={photos.setSelectedId}
                onRemove={photos.removePhoto}
              />
            )}
            {selected ? (
              <ResultView
                name={selected.name}
                result={selected.result}
                status={selected.status}
                error={selected.error}
                dpi={photos.settings.dpi}
                layout={photos.settings.layout}
                grid={grid}
                busy={output.busy}
                photoCount={items.length}
                onSave={(layout) => selected.result && void output.save(selected.result.resultId, layout, grid)}
                onSaveAll={() =>
                  void output.saveAll(items.flatMap((i) => (i.result ? [i.result.resultId] : [])))
                }
                onPrint={() => selected.result && void output.print(selected.result.resultId, photos.settings.layout, grid)}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center p-6">
                <div
                  className="rounded-md p-10 text-center transition-colors max-w-[420px] w-full"
                  style={{
                    border: `1px dashed var(${isDragOver ? '--color-accent' : '--color-border'})`,
                    background: isDragOver ? 'var(--color-app-surface)' : 'transparent',
                  }}
                >
                  <Icon
                    icon={Upload}
                    size={24}
                    strokeWidth={1.4}
                    className={isDragOver ? 'text-accent mx-auto mb-3' : 'text-text-dim mx-auto mb-3'}
                  />
                  <p className="text-[13px] text-text-secondary">
                    {isDragOver ? 'Release to add the photos' : 'Drop one or more photos here'}
                  </p>
                  <p className="text-[11px] text-text-dim mt-1">
                    Everything is processed on this computer. Nothing is uploaded.
                  </p>
                  <div className="mt-4">
                    <Button variant="primary" size="md" onClick={() => void photos.pickPhotos()}>
                      Choose photos
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <aside
            className="w-[300px] shrink-0 overflow-auto p-3 space-y-3 bg-app-base"
            style={{ borderLeft: '0.5px solid var(--color-border)' }}
          >
            {selected && (
              <AdjustPanel
                geometry={selected.geometry}
                photoName={selected.name}
                onChange={(patch) => photos.updateGeometry(selected.id, patch)}
                onReset={() => photos.resetGeometry(selected.id)}
              />
            )}
            <SettingsPanel
              settings={photos.settings}
              onChange={photos.updateSettings}
            />
          </aside>
        </div>
      )}
    </div>
  );
}
