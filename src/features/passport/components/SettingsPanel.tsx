import { Panel, Select, TextInput, type SelectOption } from '@shared/components';
import {
  BACKGROUND_COLORS,
  CUSTOM_PRESET_ID,
  CUSTOM_SIZE_LIMITS,
  DPI_OPTIONS,
  PASSPORT_PRESETS,
  SHEET_SIZES_MM,
  type BackgroundKind,
  type OutputFormat,
  type SheetLayout,
} from '@shared/passport/presets';
import { SHEET_SPACING_MAX_MM, computeSheetLayout, sheetGridLimits } from '@shared/passport/sheet-layout';
import { photoSizeFor } from '../hooks/photo-queue';
import { RangeField } from './RangeField';
import type { PassportSettings } from '../types';

const PRESET_OPTIONS: SelectOption[] = [
  ...PASSPORT_PRESETS.map((p) => ({ value: p.id, label: p.label })),
  { value: CUSTOM_PRESET_ID, label: 'Custom size' },
];

const BACKGROUND_OPTIONS: SelectOption[] = [
  { value: 'white', label: 'White' },
  { value: 'off-white', label: 'Off-white' },
  { value: 'light-blue', label: 'Light blue' },
  { value: 'light-grey', label: 'Light grey' },
  { value: 'custom', label: 'Custom colour' },
  { value: 'original', label: 'Keep original' },
];

const FORMAT_OPTIONS: SelectOption[] = [
  { value: 'jpg', label: 'JPG' },
  { value: 'png', label: 'PNG' },
];

const DPI_SELECT_OPTIONS: SelectOption[] = DPI_OPTIONS.map((d) => ({ value: String(d), label: `${d} DPI` }));

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-[11px] text-text-secondary mb-1">{label}</div>
      {children}
    </div>
  );
}

interface SettingsPanelProps {
  settings: PassportSettings;
  onChange: (patch: Partial<PassportSettings>) => void;
}

export function SettingsPanel({ settings, onChange }: SettingsPanelProps) {
  const swatch =
    settings.background === 'custom'
      ? settings.customBackgroundHex
      : settings.background === 'original'
        ? null
        : BACKGROUND_COLORS[settings.background];

  const layoutOptions: SelectOption[] = [
    { value: '4x6', label: '4 x 6 in sheet' },
    { value: 'a4', label: 'A4 sheet' },
    { value: 'single', label: 'One photo, centred on 4 x 6 in' },
  ];

  const photo = photoSizeFor(settings);
  const paper = settings.layout === 'single' ? null : SHEET_SIZES_MM[settings.layout];
  const sheet = paper
    ? {
        sheetWidthMm: paper.widthMm,
        sheetHeightMm: paper.heightMm,
        photoWidthMm: photo.widthMm,
        photoHeightMm: photo.heightMm,
      }
    : null;
  const spacing = { marginMm: settings.sheetMarginMm, gapMm: settings.sheetGapMm };
  const limits = sheet ? sheetGridLimits({ ...sheet, ...spacing }) : null;
  const plan = sheet
    ? computeSheetLayout({ ...sheet, ...spacing, columns: settings.sheetColumns, rows: settings.sheetRows })
    : null;
  const gridOptions = (max: number, autoLabel: string): SelectOption[] => [
    { value: '0', label: autoLabel },
    ...Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })),
  ];

  const setSpacing = (key: 'sheetMarginMm' | 'sheetGapMm') => (raw: string) => {
    const n = Number(raw);
    if (Number.isFinite(n)) onChange({ [key]: Math.min(SHEET_SPACING_MAX_MM, Math.max(0, n)) });
  };

  const setNumber = (key: 'customWidthMm' | 'customHeightMm') => (raw: string) => {
    const n = Number(raw);
    if (Number.isFinite(n)) {
      onChange({ [key]: Math.min(CUSTOM_SIZE_LIMITS.maxMm, Math.max(CUSTOM_SIZE_LIMITS.minMm, n)) });
    }
  };

  return (
    <div className="space-y-3">
      <Panel header="Photo size">
        <div className="p-3 space-y-3">
          <Field label="Country">
            <Select
              className="w-full"
              aria-label="Country"
              value={settings.presetId}
              options={PRESET_OPTIONS}
              onValueChange={(presetId) => onChange({ presetId })}
            />
          </Field>
          {settings.presetId === CUSTOM_PRESET_ID && (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Width (mm)">
                <TextInput
                  type="number"
                  className="w-full"
                  aria-label="Width in millimetres"
                  min={CUSTOM_SIZE_LIMITS.minMm}
                  max={CUSTOM_SIZE_LIMITS.maxMm}
                  value={settings.customWidthMm}
                  onChange={(e) => setNumber('customWidthMm')(e.target.value)}
                />
              </Field>
              <Field label="Height (mm)">
                <TextInput
                  type="number"
                  className="w-full"
                  aria-label="Height in millimetres"
                  min={CUSTOM_SIZE_LIMITS.minMm}
                  max={CUSTOM_SIZE_LIMITS.maxMm}
                  value={settings.customHeightMm}
                  onChange={(e) => setNumber('customHeightMm')(e.target.value)}
                />
              </Field>
            </div>
          )}
          <p className="text-[10px] text-text-dim">
            Head-size guidelines are approximate. Confirm the rules with the issuing authority.
          </p>
        </div>
      </Panel>

      <Panel header="Background">
        <div className="p-3 space-y-3">
          <div className="flex items-center gap-2">
            <Select
              className="flex-1"
              aria-label="Background"
              value={settings.background}
              options={BACKGROUND_OPTIONS}
              onValueChange={(background) => onChange({ background: background as BackgroundKind })}
            />
            <span
              className="w-[26px] h-[26px] rounded-[6px] shrink-0"
              style={{
                background: swatch ?? 'transparent',
                border: '0.5px solid var(--color-border-input)',
              }}
              aria-hidden="true"
            />
          </div>
          {settings.background === 'custom' && (
            <input
              type="color"
              aria-label="Custom background colour"
              className="w-full h-[26px] rounded-[6px] bg-transparent cursor-pointer"
              value={settings.customBackgroundHex}
              onChange={(e) => onChange({ customBackgroundHex: e.target.value })}
            />
          )}
        </div>
      </Panel>

      <Panel header="Adjust colour">
        <div className="p-3 space-y-3">
          <RangeField
            label="Brightness"
            min={-50}
            max={50}
            step={1}
            value={settings.brightness}
            display={settings.brightness > 0 ? `+${settings.brightness}` : String(settings.brightness)}
            onChange={(brightness) => onChange({ brightness })}
          />
          <RangeField
            label="Contrast"
            min={-50}
            max={50}
            step={1}
            value={settings.contrast}
            display={settings.contrast > 0 ? `+${settings.contrast}` : String(settings.contrast)}
            onChange={(contrast) => onChange({ contrast })}
          />
          <RangeField
            label="Colour"
            min={-50}
            max={50}
            step={1}
            value={settings.saturation}
            display={settings.saturation > 0 ? `+${settings.saturation}` : String(settings.saturation)}
            onChange={(saturation) => onChange({ saturation })}
          />
        </div>
      </Panel>

      <Panel header="Output">
        <div className="p-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Format">
              <Select
                className="w-full"
                aria-label="Format"
                value={settings.format}
                options={FORMAT_OPTIONS}
                onValueChange={(format) => onChange({ format: format as OutputFormat })}
              />
            </Field>
            <Field label="Resolution">
              <Select
                className="w-full"
                aria-label="Resolution"
                value={String(settings.dpi)}
                options={DPI_SELECT_OPTIONS}
                onValueChange={(dpi) => onChange({ dpi: Number(dpi) as PassportSettings['dpi'] })}
              />
            </Field>
          </div>
          <Field label="Print and sheet layout">
            <Select
              className="w-full"
              aria-label="Print and sheet layout"
              value={settings.layout}
              options={layoutOptions}
              onValueChange={(layout) => onChange({ layout: layout as SheetLayout })}
            />
          </Field>
          {limits && plan && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Photos per row">
                  <Select
                    className="w-full"
                    aria-label="Photos per row"
                    value={String(settings.sheetColumns)}
                    options={gridOptions(limits.maxCols, 'Auto')}
                    onValueChange={(v) => onChange({ sheetColumns: Number(v) })}
                  />
                </Field>
                <Field label="Rows">
                  <Select
                    className="w-full"
                    aria-label="Rows"
                    value={String(settings.sheetRows)}
                    options={gridOptions(limits.maxRows, 'Auto')}
                    onValueChange={(v) => onChange({ sheetRows: Number(v) })}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Margin (mm)">
                  <TextInput
                    type="number"
                    className="w-full"
                    aria-label="Sheet margin in millimetres"
                    min={0}
                    max={SHEET_SPACING_MAX_MM}
                    step={0.5}
                    value={settings.sheetMarginMm}
                    onChange={(e) => setSpacing('sheetMarginMm')(e.target.value)}
                  />
                </Field>
                <Field label="Gap between (mm)">
                  <TextInput
                    type="number"
                    className="w-full"
                    aria-label="Gap between photos in millimetres"
                    min={0}
                    max={SHEET_SPACING_MAX_MM}
                    step={0.5}
                    value={settings.sheetGapMm}
                    onChange={(e) => setSpacing('sheetGapMm')(e.target.value)}
                  />
                </Field>
              </div>
              <p className="text-[10px] text-text-dim" aria-live="polite">
                {plan.count === 0
                  ? 'This photo does not fit on the sheet.'
                  : `${plan.count} photos: ${plan.cols} per row, ${plan.rows} ${plan.rows === 1 ? 'row' : 'rows'}, paper turned ${plan.orientation}.`}
              </p>
            </>
          )}
        </div>
      </Panel>
    </div>
  );
}
