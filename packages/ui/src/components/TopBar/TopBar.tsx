// T3.2 — the single top bar replacing the four stacked strips (header +
// ProjectToolbar + ExternalFirmware + SimControls). One 44px row: brand +
// status light | project group | firmware group | sim group, with the
// utilities (help, language) pushed right. Groups own their state; the bar
// only lays them out.
import { SimStatusLight } from '../SimStatusLight/SimStatusLight';
import { ProjectGroup } from './ProjectGroup';
import { FirmwareGroup } from './FirmwareGroup';
import { SimGroup } from './SimGroup';
import { LangToggle } from './LangToggle';
import { HelpDialog } from '../HelpDialog/HelpDialog';
import { Icon } from '../ui/Icon';
import { useT } from '../../i18n';

const Divider = () => <span className="mx-1 h-5 w-px shrink-0 bg-bb-line" />;

interface TopBarProps {
  paletteOpen: boolean;
  inspectorOpen: boolean;
  onTogglePalette: () => void;
  onToggleInspector: () => void;
}

export function TopBar({ paletteOpen, inspectorOpen, onTogglePalette, onToggleInspector }: TopBarProps) {
  const t = useT();
  const panelButton = (active: boolean): string =>
    `inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors ${
      active
        ? 'border-indigo-100 bg-indigo-50 text-bb-primary'
        : 'border-transparent text-bb-muted hover:bg-slate-100 hover:text-bb-ink'
    }`;

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-2 border-b border-bb-line bg-white/95 px-3 shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
      <span className="flex shrink-0 items-center gap-2.5 pr-1">
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-[0_4px_12px_rgba(79,70,229,0.24)]">
          <Icon name="chip" size={19} />
        </span>
        <span className="flex flex-col">
          <strong className="text-[14px] font-bold leading-4 tracking-[-0.025em] text-slate-800">BreadESP</strong>
          <span className="mt-0.5 text-[8px] font-semibold leading-none tracking-[0.16em] text-slate-400">ESP32 STUDIO</span>
        </span>
      </span>
      <span className="shrink-0 rounded-full bg-slate-50 px-1 py-0.5 ring-1 ring-slate-100">
        <SimStatusLight />
      </span>
      <Divider />
      <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-1">
        <span className="flex shrink-0 items-center"><ProjectGroup /></span>
        <Divider />
        <span className="flex shrink-0 items-center"><FirmwareGroup /></span>
        <Divider />
        <span className="flex shrink-0 items-center"><SimGroup /></span>
      </div>
      <div className="ml-1 flex shrink-0 items-center gap-1 border-l border-bb-line pl-2">
        <button
          type="button"
          className={panelButton(paletteOpen)}
          aria-pressed={paletteOpen}
          aria-label={t('topbar.togglePalette')}
          title={t('topbar.togglePalette')}
          onClick={onTogglePalette}
        >
          <Icon name="panelLeft" size={16} />
        </button>
        <button
          type="button"
          className={panelButton(inspectorOpen)}
          aria-pressed={inspectorOpen}
          aria-label={t('topbar.toggleInspector')}
          title={t('topbar.toggleInspector')}
          onClick={onToggleInspector}
        >
          <Icon name="panelRight" size={16} />
        </button>
        <HelpDialog />
        <LangToggle />
      </div>
    </header>
  );
}
