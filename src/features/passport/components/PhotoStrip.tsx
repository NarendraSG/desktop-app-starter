import { CircleAlert, X } from 'lucide-react';
import { Icon } from '@renderer/components/Icon';
import type { PhotoItem } from '../types';

interface PhotoStripProps {
  items: readonly PhotoItem[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
}

export function PhotoStrip({ items, selectedId, onSelect, onRemove }: PhotoStripProps) {
  return (
    <div
      className="flex gap-2 overflow-x-auto p-2 shrink-0 bg-app-surface"
      style={{ borderBottom: '0.5px solid var(--color-border)' }}
      role="listbox"
      aria-label="Photos"
    >
      {items.map((item) => {
        const active = item.id === selectedId;
        return (
          <div
            key={item.id}
            role="option"
            aria-selected={active}
            tabIndex={0}
            onClick={() => onSelect(item.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(item.id);
              }
            }}
            className="relative w-[64px] shrink-0 cursor-pointer rounded-[6px] overflow-hidden bg-app-base"
            style={{ border: `1px solid var(${active ? '--color-accent' : '--color-border'})` }}
            title={item.name}
          >
            <div className="h-[80px] flex items-center justify-center">
              {item.result ? (
                <img src={item.result.dataUrl} alt={item.name} className="w-full h-full object-cover" />
              ) : item.status === 'error' ? (
                <Icon icon={CircleAlert} size={16} className="text-accent-red" />
              ) : (
                <span className="text-[9px] text-text-dim">Working</span>
              )}
            </div>
            <div className="px-1 py-0.5 text-[9px] text-text-muted truncate">{item.name}</div>
            <div className="absolute top-0.5 right-0.5">
              <button
                type="button"
                className="flex items-center justify-center w-[16px] h-[16px] rounded-full bg-app-deep/80 text-text-secondary hover:text-text-primary cursor-pointer"
                aria-label={`Remove ${item.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(item.id);
                }}
              >
                <Icon icon={X} size={10} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
