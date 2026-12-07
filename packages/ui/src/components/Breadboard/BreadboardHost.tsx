// Canvas host: renders the 2D Konva editor or the 3D modelled view, plus the mode
// switcher. Extracted from App so the shell keeps rendering one centre column and
// does not need to know which canvas is active.
//
// The 3D canvas is loaded lazily: it is the only consumer of three.js/drei (~1 MB
// minified), so a 2D session never parses or compiles that code, and switching to
// 3D shows the loading placeholder rather than freezing the frame that starts the
// download.
import { lazy, Suspense } from 'react';
import type { CSSProperties } from 'react';
import { useT } from '../../i18n';
import { useViewModeStore } from '../../store/viewModeStore';
import { useProjectStore } from '../../store/projectStore';
import { Icon } from '../ui/Icon';
import { BreadboardCanvas } from './BreadboardCanvas';
import { EmptyGuide } from './EmptyGuide';
import { ViewModeToggle } from '../Breadboard3D/ViewModeToggle';
import { GuidePanel } from '../Guide/GuidePanel';
import { useGuide } from '../Guide/useGuide';

const Canvas3D = lazy(async () => {
  const module = await import('../Breadboard3D/Canvas3D');
  return { default: module.Canvas3D };
});

export function BreadboardHost() {
  const mode = useViewModeStore((s) => s.mode);
  const chip = useProjectStore((s) => s.netlist.chip);
  const partCount = useProjectStore((s) => s.netlist.peripherals.length);
  const wireCount = useProjectStore((s) => s.netlist.wires.length);
  const { emptyGuideVisible } = useGuide();
  const t = useT();
  return (
    <section style={host} className="bg-white">
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-bb-line bg-white px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-50 text-bb-primary">
            <Icon name="grid" size={13} />
          </span>
          <h1 className="m-0 whitespace-nowrap text-xs font-semibold tracking-tight text-slate-700">{t('workspace.title')}</h1>
          <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase text-slate-500">{chip}</span>
        </div>
        <div className="flex min-w-0 items-center gap-2 text-[10px] text-bb-muted">
          <span className="whitespace-nowrap">{t('workspace.parts', { count: partCount })}</span>
          <span className="h-0.5 w-0.5 rounded-full bg-slate-300" />
          <span className="whitespace-nowrap">{t('workspace.wires', { count: wireCount })}</span>
        </div>
        <div className="ml-auto"><ViewModeToggle /></div>
      </header>
      <div className="canvas-stage">
        {mode === '2d' ? (
          <BreadboardCanvas />
        ) : (
          <Suspense
            fallback={
              <div style={loading} className="flex h-full items-center justify-center text-xs text-bb-muted">
                {t('canvas3d.loading')}
              </div>
            }
          >
            <Canvas3D />
          </Suspense>
        )}
        {/* The empty-board card used to render inside the 2D canvas only, which
            left the default view (3D) with no guidance at all on a blank
            board. Mounted here it covers both views; useGuide keeps it from
            competing with the guide panel, whose five steps already include
            the card's three. */}
        {emptyGuideVisible && <EmptyGuide />}
        {/* Onboarding P1: a live checklist over the canvas area. It reads real
            state and hides itself once every step is satisfied, so it never
            needs a "next" button — and it must live here rather than inside
            either canvas, because the default view is 3D and switching views
            must not make the guide disappear. */}
        <GuidePanel />
      </div>
    </section>
  );
}

const host: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  minWidth: 0,
  minHeight: 0,
  position: 'relative',
};

const loading: CSSProperties = {
  flex: 1,
  minHeight: 0,
  background: '#dfe6ef',
};
