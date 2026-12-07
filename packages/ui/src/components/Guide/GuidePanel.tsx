// Onboarding P1 — the five-step first-project guide panel.
//
// Deliberately NOT a modal and NOT a wizard: there is no "next" button and no
// step index to advance. The panel is a live checklist that reads real app
// state (guideSteps.ts decides what counts), so the only way to tick a step is
// to do the thing. It sits in a corner of the canvas area and never blocks
// the board, the palette or the toolbar.
//
// It disappears on its own once every step is satisfied, and can be dismissed
// for good (persisted under breadesp.onboarding.v1, same key as the P0
// welcome dialog).
import { useState } from 'react';
import { useOnboardingStore } from '../../store/onboardingStore';
import { useT, type MessageKey } from '../../i18n';
import { Icon } from '../ui/Icon';
import { GUIDE_STEPS, stepDone, type GuideStepId } from './guideSteps';
import { useGuide } from './useGuide';

/**
 * Title + hint keys per step. Typed with MessageKey so a renamed or missing
 * i18n key is a compile error, not a runtime `undefined` in the panel.
 */
const STEP_COPY: Record<GuideStepId, { title: MessageKey; hint: MessageKey }> = {
  project: { title: 'guide.step.project', hint: 'guide.hint.project' },
  part: { title: 'guide.step.part', hint: 'guide.hint.part' },
  wire: { title: 'guide.step.wire', hint: 'guide.hint.wire' },
  firmware: { title: 'guide.step.firmware', hint: 'guide.hint.firmware' },
  run: { title: 'guide.step.run', hint: 'guide.hint.run' },
};

export function GuidePanel() {
  const t = useT();
  const { state, visible, active, done } = useGuide();
  const dismissGuide = useOnboardingStore((s) => s.dismissGuide);

  // Collapsing is a view preference the user owns, not a state transition:
  // the panel stays expanded so the next action stays visible, and only a
  // deliberate click folds it down to the header chip. Auto-collapsing on the
  // first completed step hid exactly the hint the user needed next.
  const [collapsed, setCollapsed] = useState(false);

  if (!visible) return null;

  return (
    <aside
      aria-label={t('guide.title')}
      className="pointer-events-auto absolute right-3 top-3 z-20 w-[272px] rounded-xl border border-bb-line bg-white/95 shadow-lg backdrop-blur"
    >
      <header className="flex items-center gap-2 border-b border-bb-line px-3 py-2">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-indigo-50 text-bb-primary">
          <Icon name="chip" size={12} />
        </span>
        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-bb-ink">
          {t('guide.title')}
        </span>
        <span className="shrink-0 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-bb-muted">
          {t('guide.progress', { done, total: GUIDE_STEPS.length })}
        </span>
        <button
          type="button"
          className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-bb-muted hover:bg-slate-100 hover:text-bb-ink"
          title={collapsed ? t('guide.expand') : t('guide.collapse')}
          aria-label={collapsed ? t('guide.expand') : t('guide.collapse')}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((v) => !v)}
        >
          <Icon name={collapsed ? 'chevronDown' : 'chevronRight'} size={13} />
        </button>
        <button
          type="button"
          className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-bb-muted hover:bg-slate-100 hover:text-bb-ink"
          title={t('guide.dismiss')}
          aria-label={t('guide.dismiss')}
          onClick={dismissGuide}
        >
          <Icon name="close" size={13} />
        </button>
      </header>

      {!collapsed && (
        <ol className="m-0 flex list-none flex-col gap-0.5 p-2">
          {GUIDE_STEPS.map((step, i) => {
            const isDone = stepDone(step, state);
            const isActive = step === active;
            const copy = STEP_COPY[step];
            return (
              <li
                key={step}
                className={`rounded-lg px-2 py-1.5 transition-colors ${
                  isActive ? 'bg-indigo-50/70' : ''
                }`}
              >
                <div className="flex items-start gap-2">
                  <span
                    aria-hidden
                    className={`mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-semibold ${
                      isDone
                        ? 'bg-emerald-500 text-white'
                        : isActive
                          ? 'bg-bb-primary text-white'
                          : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {isDone ? <Icon name="check" size={10} /> : i + 1}
                  </span>
                  <span
                    className={`min-w-0 text-[11px] leading-4 ${
                      isDone ? 'text-bb-muted line-through' : 'text-bb-ink'
                    } ${isActive ? 'font-semibold' : ''}`}
                  >
                    {t(copy.title)}
                  </span>
                </div>
                {isActive && (
                  <p className="m-0 mt-1 pl-6 text-[10px] leading-4 text-bb-muted">
                    {t(copy.hint)}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
