import { ArrowRight, CircleAlert, CircleCheck, Download, Printer, TriangleAlert } from 'lucide-react';
import { Button, LoadingState, Panel } from '@shared/components';
import { Icon } from '@renderer/components/Icon';
import type { PassportCheckStatus } from '@shared/ipc/types';
import type { SheetLayout } from '@shared/passport/presets';
import type { OutputBusy, SheetGrid } from '../hooks/usePassportOutput';
import type { PhotoStatus, ProcessedPhoto } from '../types';
import { SheetPreview } from './SheetPreview';

const CHECK_ICON = {
  ok: { icon: CircleCheck, className: 'text-accent-green' },
  warn: { icon: TriangleAlert, className: 'text-accent-amber' },
  error: { icon: CircleAlert, className: 'text-accent-red' },
} as const satisfies Record<PassportCheckStatus, unknown>;

const IMAGE_HEIGHT = 'min(52vh, 460px)';

function formatBytes(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface ResultViewProps {
  name: string;
  result: ProcessedPhoto | null;
  status: PhotoStatus;
  error: string | null;
  dpi: number;
  layout: SheetLayout;
  grid: SheetGrid;
  busy: OutputBusy;
  /** More than one means "Save all" is offered; zero hides it. */
  photoCount: number;
  onSave: (layout: SheetLayout) => void;
  onSaveAll: () => void;
  onPrint: () => void;
}

export function ResultView({
  name,
  result,
  status,
  error,
  dpi,
  layout,
  grid,
  busy,
  photoCount,
  onSave,
  onSaveAll,
  onPrint,
}: ResultViewProps) {
  const refreshing = status === 'processing' || status === 'queued';

  if (!result) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        {status === 'error' ? (
          <div className="text-center">
            <Icon icon={CircleAlert} size={22} className="text-accent-red mx-auto mb-2" />
            <p className="text-[12px] text-text-secondary">{name}</p>
            <p className="text-[11px] text-text-muted mt-1">{error ?? 'This photo could not be processed.'}</p>
          </div>
        ) : (
          <LoadingState label="Preparing the photo" />
        )}
      </div>
    );
  }

  const canAct = busy === null && !refreshing;

  return (
    <div className="flex-1 overflow-auto p-4">
      <div className="flex flex-wrap gap-4 items-start justify-center">
        <div className="flex items-center gap-3" style={{ opacity: refreshing ? 0.6 : 1 }}>
          <figure className="flex flex-col items-center gap-2 m-0">
            <div className="bg-app-deep p-3 rounded-[8px]" style={{ border: '0.5px solid var(--color-border)' }}>
              <img
                src={result.originalDataUrl}
                alt={`Original photo ${name}`}
                className="block shadow-md"
                style={{ height: IMAGE_HEIGHT, width: 'auto', maxWidth: '36vw' }}
              />
            </div>
            <figcaption className="text-[11px] text-text-muted">Original</figcaption>
          </figure>

          <Icon icon={ArrowRight} size={16} className="text-text-dim shrink-0" aria-hidden="true" />

          <figure className="flex flex-col items-center gap-2 m-0">
            <div className="bg-app-deep p-3 rounded-[8px]" style={{ border: '0.5px solid var(--color-border)' }}>
              <img
                src={result.dataUrl}
                alt={`Passport photo of ${name}`}
                className="block shadow-md"
                style={{ height: IMAGE_HEIGHT, aspectRatio: `${result.widthPx} / ${result.heightPx}` }}
              />
            </div>
            <figcaption className="text-[11px] text-text-muted tabular-nums">
              Passport photo · {result.widthMm} x {result.heightMm} mm · {result.widthPx} x {result.heightPx} px ·{' '}
              {dpi} DPI · {formatBytes(result.bytes)}
            </figcaption>
          </figure>
        </div>

        <div className="w-[320px] max-w-full space-y-3">
          <Panel header="Checks">
            <ul className="p-3 space-y-2">
              {result.checks.map((check) => {
                const { icon, className } = CHECK_ICON[check.status];
                return (
                  <li key={check.id} className="flex gap-2 text-[11px] text-text-secondary">
                    <Icon icon={icon} size={14} className={`${className} shrink-0 mt-px`} />
                    <span>{check.message}</span>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <SheetPreview
            photoDataUrl={result.dataUrl}
            photoWidthMm={result.widthMm}
            photoHeightMm={result.heightMm}
            layout={layout}
            grid={grid}
          />

          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="md" onClick={onPrint} disabled={!canAct}>
              <Icon icon={Printer} size={13} className="mr-1.5" />
              {busy === 'print' ? 'Printing…' : 'Print'}
            </Button>
            <Button variant="secondary" size="md" onClick={() => onSave('single')} disabled={!canAct}>
              <Icon icon={Download} size={13} className="mr-1.5" />
              Save photo
            </Button>
            {layout !== 'single' && (
              <Button variant="secondary" size="md" onClick={() => onSave(layout)} disabled={!canAct}>
                Save sheet
              </Button>
            )}
            {photoCount > 1 && (
              <Button variant="secondary" size="md" onClick={onSaveAll} disabled={busy !== null}>
                Save all ({photoCount})
              </Button>
            )}
          </div>
          <p className="text-[10px] text-text-dim">
            Print opens your system print dialog. Set the paper size there to match the sheet layout and print at 100%
            (actual size).
          </p>
        </div>
      </div>
    </div>
  );
}
