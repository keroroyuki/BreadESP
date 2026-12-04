// T3.6 — collapsible bottom dock hosting the four instrument panels
// (dev-plan UI pass). Each panel toggles independently; the whole dock
// collapses to its 28px strip. The hosted panels (SerialConsole /
// Oscilloscope / ScreenView / WaveGen) render zero-change; this component
// only adds the wrapper each one needs: a fixed min-width so a pair never
// squeezes, with horizontal scroll inside the dock when the window is
// narrower than the visible set.
import { useEffect, useState } from 'react';
import { useT, type MessageKey } from '../../i18n';
import {
  DOCK_PANEL_ORDER,
  DOCK_STORAGE_KEY,
  DEFAULT_DOCK_VISIBLE,
  parseDockVisible,
  serializeDockVisible,
  toggleDockPanel,
  type DockPanelId,
} from './dockPrefs';
import { Icon } from '../ui/Icon';
import { SerialConsole } from '../SerialConsole/SerialConsole';
import { Oscilloscope } from '../Oscilloscope/Oscilloscope';
import { ScreenView } from '../ScreenView/ScreenView';
import { WaveGen } from '../WaveGen/WaveGen';

/** Per-panel floor width (px): the content each panel needs to stay usable. */
const PANEL_MIN_WIDTH: Record<DockPanelId, number> = {
  serial: 360,
  scope: 440,
  screen: 270,
  wavegen: 300,
};

/** Dock content height below the 28px strip (matches the old 220px + strip). */
const CONTENT_HEIGHT = 192;

/** Tab glyphs: shape carries the meaning, the label stays for precision. */
const DOCK_ICONS: Record<DockPanelId, string> = {
  serial: 'M4 6h16v12H4zM7.5 10.5l2 1.5-2 1.5M12 14h4',
  scope: 'M3 12h3l2.2-4.5L11 16l2.5-6 1.8 3H21',
  screen: 'M3 5h18v11H3zM9 20h6M12 16v4',
  wavegen: 'M3 12c2.4-6 5.1-6 7.5 0s5.1 6 7.5 0',
};

function readStored(): DockPanelId[] {
  try {
    return parseDockVisible(localStorage.getItem(DOCK_STORAGE_KEY));
  } catch {
    return [...DEFAULT_DOCK_VISIBLE];
  }
}

function writeStored(visible: readonly DockPanelId[]): void {
  try {
    localStorage.setItem(DOCK_STORAGE_KEY, serializeDockVisible(visible));
  } catch {
    // A throwing storage (private mode) must not break the dock.
  }
}

export function BottomDock() {
  const [visible, setVisible] = useState<DockPanelId[]>(readStored);
  const [collapsed, setCollapsed] = useState(false);
  const t = useT();

  useEffect(() => {
    writeStored(visible);
  }, [visible]);

  const toggle = (id: DockPanelId): void => setVisible((v) => toggleDockPanel(v, id));

  return (
    <section className="flex shrink-0 flex-col border-t border-bb-line bg-white">
      <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-slate-100 bg-slate-50/60 px-3">
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="mr-2 inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border border-transparent bg-transparent px-2 text-[11px] font-medium text-bb-ink transition-colors hover:border-slate-200 hover:bg-white"
          title={collapsed ? t('dock.expand') : t('dock.collapse')}
        >
          <Icon name={collapsed ? 'chevronRight' : 'chevronDown'} size={12} />
          {collapsed ? t('dock.expand') : t('dock.collapse')}
        </button>
        {DOCK_PANEL_ORDER.map((id) => {
          const labelKey: MessageKey = `dock.${id}`;
          const on = visible.includes(id);
          return (
            <button
              key={id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(id)}
              className={`inline-flex h-7 items-center rounded-lg border px-2.5 text-[10px] font-medium transition-all cursor-pointer ${
                on
                  ? 'border-indigo-200 bg-white text-bb-primary shadow-sm ring-1 ring-indigo-100'
                  : 'border-transparent bg-transparent text-bb-muted hover:bg-white hover:text-bb-ink'
              }`}
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="mr-1 shrink-0"
                aria-hidden
              >
                <path d={DOCK_ICONS[id]} />
              </svg>
              {t(labelKey)}
            </button>
          );
        })}
      </div>
      {!collapsed && (
        <div
          className="flex overflow-x-auto"
          style={{ height: CONTENT_HEIGHT }}
        >
          {visible.map((id) => (
            <div
              key={id}
              className="flex min-w-0 shrink-0 flex-col border-r border-bb-line last:border-r-0"
              style={{ minWidth: PANEL_MIN_WIDTH[id], width: `${100 / Math.max(visible.length, 1)}%` }}
            >
              {id === 'serial' && <SerialConsole />}
              {id === 'scope' && <Oscilloscope />}
              {id === 'screen' && <ScreenView />}
              {id === 'wavegen' && <WaveGen />}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
