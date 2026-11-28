import { RotateCcw, RotateCw } from 'lucide-react';
import { Button, Panel } from '@shared/components';
import { Icon } from '@renderer/components/Icon';
import { RangeField } from './RangeField';
import type { PhotoGeometry } from '../types';

interface AdjustPanelProps {
  geometry: PhotoGeometry;
  photoName: string;
  onChange: (patch: Partial<PhotoGeometry>) => void;
  onReset: () => void;
}

const nextTurn = (rotation: PhotoGeometry['rotation'], delta: 90 | -90): PhotoGeometry['rotation'] =>
  ((((rotation + delta) % 360) + 360) % 360) as PhotoGeometry['rotation'];

export function AdjustPanel({ geometry, photoName, onChange, onReset }: AdjustPanelProps) {
  return (
    <Panel header={`Framing: ${photoName}`}>
      <div className="p-3 space-y-3">
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => onChange({ rotation: nextTurn(geometry.rotation, -90) })}
            aria-label="Rotate left"
          >
            <Icon icon={RotateCcw} size={13} className="mr-1" />
            Left
          </Button>
          <Button
            variant="secondary"
            onClick={() => onChange({ rotation: nextTurn(geometry.rotation, 90) })}
            aria-label="Rotate right"
          >
            <Icon icon={RotateCw} size={13} className="mr-1" />
            Right
          </Button>
          <span className="flex-1" />
          <Button variant="secondary" onClick={onReset}>
            Reset
          </Button>
        </div>
        <RangeField
          label="Straighten"
          min={-15}
          max={15}
          step={0.5}
          value={geometry.straighten}
          display={`${geometry.straighten}°`}
          onChange={(straighten) => onChange({ straighten })}
        />
        <RangeField
          label="Zoom"
          min={0.7}
          max={1.5}
          step={0.01}
          value={geometry.zoom}
          display={`${geometry.zoom.toFixed(2)}x`}
          onChange={(zoom) => onChange({ zoom })}
        />
        <RangeField
          label="Move left or right"
          min={-0.3}
          max={0.3}
          step={0.005}
          value={geometry.offsetX}
          display={`${Math.round(geometry.offsetX * 100)}%`}
          onChange={(offsetX) => onChange({ offsetX })}
        />
        <RangeField
          label="Move up or down"
          min={-0.3}
          max={0.3}
          step={0.005}
          value={geometry.offsetY}
          display={`${Math.round(geometry.offsetY * 100)}%`}
          onChange={(offsetY) => onChange({ offsetY })}
        />
      </div>
    </Panel>
  );
}
