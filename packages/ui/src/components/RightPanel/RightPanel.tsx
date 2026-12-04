// T4.4 — right column: Radix Tabs over [Properties][Debug]. The Debug tab
// hosts the Inspector unchanged (forceMount keeps its input state alive
// across tab switches); picking an instance on the canvas auto-switches to
// Properties so the edit target is immediately visible.
import { useEffect, useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { useT } from '../../i18n';
import { useSelectionStore } from '../../store/selectionStore';
import { PropsPanel } from '../PropsPanel/PropsPanel';
import { Inspector } from '../Inspector/Inspector';

export function RightPanel() {
  const instanceId = useSelectionStore((s) => s.instanceId);
  const [tab, setTab] = useState('properties');
  const t = useT();

  useEffect(() => {
    if (instanceId !== null) setTab('properties');
  }, [instanceId]);

  // Segmented control rather than underline tabs: two peers in a 300 px column
  // read better as one switch than as two half-width strips with a rule.
  const triggerClass = (activeFor: string): string =>
    `h-7 flex-1 cursor-pointer rounded-md border-0 text-[11px] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-bb-primary/40 ${
      tab === activeFor
        ? 'bg-white font-semibold text-bb-ink shadow-sm ring-1 ring-slate-200/60'
        : 'bg-transparent text-bb-muted hover:text-bb-ink'
    }`;

  return (
    <Tabs.Root
      value={tab}
      onValueChange={setTab}
      className="app-right-panel flex h-full min-h-0 w-[304px] shrink-0 flex-col bg-white"
    >
      <Tabs.List className="mx-3 my-3 flex h-9 shrink-0 items-center gap-1 rounded-[10px] bg-slate-100 p-1">
        <Tabs.Trigger value="properties" className={triggerClass('properties')}>
          {t('props.title')}
        </Tabs.Trigger>
        <Tabs.Trigger value="debug" className={triggerClass('debug')}>
          {t('props.debug')}
        </Tabs.Trigger>
      </Tabs.List>
      <Tabs.Content value="properties" className="min-h-0 flex-1 overflow-auto">
        <PropsPanel />
      </Tabs.Content>
      <Tabs.Content
        value="debug"
        forceMount
        className="min-h-0 flex-1 overflow-auto data-[state=inactive]:hidden"
      >
        <Inspector />
      </Tabs.Content>
    </Tabs.Root>
  );
}
