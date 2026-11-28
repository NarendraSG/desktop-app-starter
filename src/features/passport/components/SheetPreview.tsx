import { Panel } from '@shared/components';
import { planSheet } from '@shared/passport/sheet-layout';
import type { SheetLayout } from '@shared/passport/presets';
import type { SheetGrid } from '../hooks/usePassportOutput';

const LAYOUT_NAME: Record<SheetLayout, string> = {
  single: 'One photo on 4 x 6 in',
  '4x6': '4 x 6 in sheet',
  a4: 'A4 sheet',
};

interface SheetPreviewProps {
  photoDataUrl: string;
  photoWidthMm: number;
  photoHeightMm: number;
  layout: SheetLayout;
  grid: SheetGrid;
}

/** Draws the paper with the photo placed exactly where the printed page will have it. */
export function SheetPreview({ photoDataUrl, photoWidthMm, photoHeightMm, layout, grid }: SheetPreviewProps) {
  const plan = planSheet(layout, { widthMm: photoWidthMm, heightMm: photoHeightMm }, grid);
  const pct = (value: number, total: number) => `${(value / total) * 100}%`;
  const header =
    plan.count === 0
      ? `${LAYOUT_NAME[layout]}: photo does not fit`
      : `${LAYOUT_NAME[layout]}: ${plan.count} ${plan.count === 1 ? 'photo' : 'photos'}`;

  return (
    <Panel header={header}>
      <div className="p-3 flex justify-center bg-app-deep">
        <div
          className="relative bg-white shadow-md"
          role="img"
          aria-label={`${plan.count} photos on a ${plan.orientation} ${LAYOUT_NAME[layout]}`}
          style={{
            aspectRatio: `${plan.widthMm} / ${plan.heightMm}`,
            width: plan.orientation === 'landscape' ? '100%' : '62%',
            border: '0.5px solid var(--color-border)',
          }}
        >
          {plan.positionsMm.map((p) => (
            <img
              key={`${p.x}-${p.y}`}
              src={photoDataUrl}
              alt=""
              draggable={false}
              className="absolute block"
              style={{
                left: pct(p.x, plan.widthMm),
                top: pct(p.y, plan.heightMm),
                width: pct(photoWidthMm, plan.widthMm),
                height: pct(photoHeightMm, plan.heightMm),
              }}
            />
          ))}
        </div>
      </div>
    </Panel>
  );
}
