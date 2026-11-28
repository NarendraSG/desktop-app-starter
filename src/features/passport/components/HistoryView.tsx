import { ArrowLeft, History, Trash2 } from 'lucide-react';
import { Button, EmptyState, LoadingState } from '@shared/components';
import { Icon } from '@renderer/components/Icon';
import type { PassportHistoryEntry, PassportHistoryItem } from '@shared/ipc/types';
import type { SheetLayout } from '@shared/passport/presets';
import type { HistoryDetail } from '../hooks/usePassportHistory';
import type { OutputBusy, SheetGrid } from '../hooks/usePassportOutput';
import { ResultView } from './ResultView';

const formatDate = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

interface HistoryViewProps {
  items: readonly PassportHistoryItem[];
  loading: boolean;
  detail: HistoryDetail | null;
  layout: SheetLayout;
  grid: SheetGrid;
  busy: OutputBusy;
  onOpen: (id: string) => void;
  onBack: () => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  onApplySettings: (entry: PassportHistoryEntry) => void;
  onSave: (resultId: string, layout: SheetLayout) => void;
  onPrint: (resultId: string, layout: SheetLayout) => void;
}

export function HistoryView({
  items,
  loading,
  detail,
  layout,
  grid,
  busy,
  onOpen,
  onBack,
  onDelete,
  onClear,
  onApplySettings,
  onSave,
  onPrint,
}: HistoryViewProps) {
  if (detail) {
    const { entry, result } = detail;
    return (
      <div className="flex flex-col flex-1 min-h-0">
        <div
          className="flex items-center gap-2 h-[36px] px-3 shrink-0 bg-app-surface"
          style={{ borderBottom: '0.5px solid var(--color-border)' }}
        >
          <Button variant="secondary" onClick={onBack}>
            <Icon icon={ArrowLeft} size={13} className="mr-1" />
            History
          </Button>
          <span className="text-[12px] text-text-secondary truncate">
            {entry.sourceName} · {entry.presetLabel} · {formatDate(entry.updatedAt)}
          </span>
          <span className="flex-1" />
          <Button variant="secondary" onClick={() => onApplySettings(entry)}>
            Use these settings
          </Button>
          <Button variant="secondary" onClick={() => onDelete(entry.id)}>
            <Icon icon={Trash2} size={13} className="mr-1" />
            Delete
          </Button>
        </div>
        <ResultView
          name={entry.sourceName}
          result={result}
          status="done"
          error={null}
          dpi={entry.dpi}
          layout={layout}
          grid={grid}
          busy={busy}
          photoCount={0}
          onSave={(l) => onSave(result.resultId, l)}
          onSaveAll={() => undefined}
          onPrint={() => onPrint(result.resultId, layout)}
        />
      </div>
    );
  }

  if (loading && items.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <LoadingState label="Loading history" />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <EmptyState
          icon={History}
          title="No history yet"
          description="Photos you create appear here, so you can come back to print or save them again."
        />
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-auto p-4">
      <div className="flex items-center justify-between mb-3">
        <p className="text-[11px] text-text-muted">
          {items.length} saved on this computer. The latest 50 are kept.
        </p>
        <Button variant="secondary" onClick={onClear}>
          Clear history
        </Button>
      </div>
      <ul className="grid gap-3 list-none p-0 m-0" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))' }}>
        {items.map((item) => {
          const issues = item.checks.filter((c) => c.status !== 'ok').length;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onOpen(item.id)}
                className="w-full text-left rounded-[8px] bg-app-surface hover:bg-app-hover cursor-pointer overflow-hidden"
                style={{ border: '0.5px solid var(--color-border)' }}
              >
                <div className="bg-app-deep flex items-center justify-center h-[170px]">
                  <img src={item.thumbDataUrl} alt={`Passport photo from ${item.sourceName}`} className="max-h-full max-w-full" />
                </div>
                <div className="p-2">
                  <div className="text-[11px] text-text-primary truncate">{item.sourceName}</div>
                  <div className="text-[10px] text-text-muted truncate">{item.presetLabel}</div>
                  <div className="text-[10px] text-text-dim">
                    {formatDate(item.updatedAt)}
                    {issues > 0 ? ` · ${issues} warning${issues === 1 ? '' : 's'}` : ''}
                  </div>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
