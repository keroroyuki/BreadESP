// PRD: §F-BB-2, §F-EXT-1 — Peripheral palette. Drag to place on the breadboard.
// The list is registry-driven (dev-plan P5.1): every registered factory —
// built-in or third-party — appears automatically with its displayName and
// version; no per-kind UI code is required for a peripheral to be placeable.
// P5.2: re-renders when a catalog load mirrors new kinds into the registry.
// T3.1: instant search over label/kind (paletteFilter, pure) with a result
// counter; the blank query keeps the full registry order.
//
// Visual pass: entries are grouped by signal family (input / output / display /
// sensor / instrument) and carry the kind's glyph and accent colour, so the
// palette reads as a parts tray instead of a list of strings. Grouping is
// presentational only — the registry order inside a group is preserved and
// third-party kinds land under "Extensions" with the generic chip glyph.
import { useMemo, useState } from 'react';
import { paletteEntries } from './paletteEntries';
import { filterPaletteEntries } from './paletteFilter';
import { useMarketplaceStore } from '../../store/marketplaceStore';
import { useT } from '../../i18n';
import { PartIconTile } from '../parts/PartIcon';
import { Icon } from '../ui/Icon';
import { useProjectStore } from '../../store/projectStore';
import { useSelectionStore } from '../../store/selectionStore';
import { toast } from '../../store/toastStore';
import { NODE_H, NODE_W, MCU_NODE } from '../Breadboard/pinLayout';
import { snappedPlacement } from '../Breadboard/canvasView';
import {
  CATEGORY_ACCENT,
  CATEGORY_LABEL_KEY,
  CATEGORY_ORDER,
  PART_COPY,
  partVisual,
  type PartCategory,
} from '../parts/partVisuals';

interface PaletteRow {
  kind: string;
  /** Localized name — also the field `filterPaletteEntries` searches. */
  label: string;
  version: string;
  name: string;
  role: string;
  category: PartCategory;
}

export function Palette() {
  // paletteEntries() reads the live module registry; registryTick re-runs it
  // when a catalog load mirrored new remote kinds into this process (P5.2).
  const registryTick = useMarketplaceStore((s) => s.registryTick);
  const [query, setQuery] = useState('');
  const t = useT();
  const entries = useMemo(() => paletteEntries(), [registryTick]);
  // Search the name the user actually sees, while keeping the machine kind
  // searchable too (filterPaletteEntries already matches `kind`).
  const rows = useMemo<PaletteRow[]>(
    () =>
      entries.map((e) => {
        const copy = PART_COPY[e.kind];
        const name = copy === undefined ? e.label : t(copy.name);
        return {
          kind: e.kind,
          label: name,
          version: e.version,
          name,
          role: copy === undefined ? t('part.category.other') : t(copy.role),
          category: partVisual(e.kind).category,
        };
      }),
    [entries, t],
  );
  const visible = useMemo(
    () => filterPaletteEntries(rows, query) as PaletteRow[],
    [rows, query],
  );
  const groups = useMemo(
    () =>
      CATEGORY_ORDER.map((category) => ({
        category,
        items: visible.filter((r) => r.category === category),
      })).filter((g) => g.items.length > 0),
    [visible],
  );
  const layout = useProjectStore((s) => s.layout);
  const addPeripheral = useProjectStore((s) => s.addPeripheral);
  const selectInstance = useSelectionStore((s) => s.selectInstance);

  const onDragStart = (e: React.DragEvent, kind: string): void => {
    e.dataTransfer?.setData('text/plain', kind);
    if (e.dataTransfer !== null) e.dataTransfer.effectAllowed = 'copy';
    // Both canvas renderers read this scratch value; dataTransfer keeps the
    // drag interoperable with native HTML drop targets as well.
    (window as unknown as { __bb_drag_kind?: string }).__bb_drag_kind = kind;
  };

  /** Find an open grid cell near the MCU instead of stacking every new part. */
  const quickPlace = (kind: string): void => {
    const occupied = (x: number, y: number): boolean =>
      layout.some((item) =>
        x < item.x + NODE_W + 18 && x + NODE_W + 18 > item.x &&
        y < item.y + NODE_H + 18 && y + NODE_H + 18 > item.y,
      ) || (
        x < MCU_NODE.x + MCU_NODE.w + 18 && x + NODE_W + 18 > MCU_NODE.x &&
        y < MCU_NODE.y + MCU_NODE.h + 18 && y + NODE_H + 18 > MCU_NODE.y
      );
    let x = 300;
    let y = 70;
    outer: for (const rowY of [70, 190, 310, 420]) {
      for (const colX of [300, 480, 660]) {
        if (!occupied(colX, rowY)) {
          x = colX;
          y = rowY;
          break outer;
        }
      }
    }
    const placed = snappedPlacement(x, y, NODE_W, NODE_H);
    const instanceId = addPeripheral(kind, placed.x, placed.y);
    selectInstance(instanceId);
    toast.info(t('canvas.placed', { kind }));
  };

  return (
    <aside className="flex min-h-0 flex-1 flex-col bg-white px-3 pb-2 pt-3.5">
      <div className="flex items-center gap-2 px-0.5">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-50 text-bb-primary">
          <Icon name="chip" size={13} />
        </span>
        <h3 className="m-0 text-xs font-semibold tracking-tight text-slate-700">{t('palette.title')}</h3>
        <span className="ml-auto rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium tabular-nums text-bb-muted">
          {visible.length}
        </span>
      </div>
      <div className="relative mt-3">
        <input
          className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-8 pr-8 text-[11px] text-bb-ink outline-none transition-colors placeholder:text-slate-400 focus:border-indigo-300 focus:bg-white focus:ring-4 focus:ring-indigo-500/10"
          value={query}
          placeholder={t('palette.searchPlaceholder')}
          spellCheck={false}
          aria-label={t('palette.searchPlaceholder')}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Icon name="search" size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
        {query !== '' && (
          <button
            type="button"
            className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md border-0 bg-transparent text-slate-400 hover:bg-slate-200/70 hover:text-slate-600"
            aria-label={t('common.close')}
            title={t('common.close')}
            onClick={() => setQuery('')}
          >
            <Icon name="close" size={11} />
          </button>
        )}
      </div>
      <p className="mx-0.5 mt-2.5 flex items-center gap-1.5 rounded-lg bg-slate-50 px-2 py-1.5 text-[10px] leading-3 text-bb-muted">
        <Icon name="plus" size={11} className="shrink-0 text-bb-primary" />
        {t('palette.hint')}
      </p>

      <div className="modern-scroll mt-1 min-h-0 flex-1 overflow-y-auto pr-0.5">
        {groups.map((group) => (
          <section key={group.category} className="pt-1.5 first:pt-0">
            <header className="flex items-center gap-1.5 px-1 pb-0.5 pt-1">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: CATEGORY_ACCENT[group.category] }}
              />
              <span className="text-[10px] font-medium uppercase tracking-wider text-bb-muted">
                {t(CATEGORY_LABEL_KEY[group.category])}
              </span>
              <span className="ml-auto text-[9px] tabular-nums text-slate-400">{group.items.length}</span>
            </header>
            <div className="flex flex-col gap-0.5">
              {group.items.map((row) => (
                <button
                  key={row.kind}
                  type="button"
                  draggable
                  onDragStart={(e) => onDragStart(e, row.kind)}
                  onClick={() => quickPlace(row.kind)}
                  aria-label={`${t('palette.add')} ${row.name}`}
                  title={`${row.name} · ${row.kind} v${row.version}`}
                  className="group flex w-full cursor-grab items-center gap-2.5 rounded-xl border border-transparent bg-white px-2 py-2 text-left
                    transition-all duration-150 hover:border-indigo-100 hover:bg-indigo-50/40 hover:shadow-sm active:cursor-grabbing active:scale-[0.985]
                    focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bb-primary/30"
                >
                  <span className="transition-transform duration-150 group-hover:scale-105"><PartIconTile kind={row.kind} size={32} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-1">
                      <span className="truncate text-[11px] font-medium leading-4 text-slate-700">
                        {row.name}
                      </span>
                    </span>
                    <span className="mt-0.5 block truncate text-[9.5px] leading-3 text-bb-muted">{row.role}</span>
                  </span>
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-400 opacity-0 transition-all group-hover:border-indigo-200 group-hover:bg-indigo-50 group-hover:text-bb-primary group-hover:opacity-100 group-focus-visible:opacity-100">
                    <Icon name="plus" size={10} />
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))}
        {visible.length === 0 && (
          <div className="px-2 py-6 text-center text-[11px] text-slate-400">{t('palette.noMatch')}</div>
        )}
      </div>
    </aside>
  );
}
