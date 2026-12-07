// Onboarding P0 — first-run welcome dialog.
//
// The whole point is that a zero-experience user reaches a blinking LED
// without typing a single path: one button asks the Bridge to build the demo
// project (`proj:createDemo` picks the folder, template and firmware), then
// this component hydrates the store and starts the simulation.
//
// It is deliberately NOT a tutorial: nothing here counts steps or says
// "next". The dialog only appears on a cold start (no project open, not
// dismissed) and disappears for good once a project exists.
import { useEffect, useState } from 'react';
import { bridge } from '../../ipc/bridge';
import { useProjectStore } from '../../store/projectStore';
import { toast } from '../../store/toastStore';
import { useT, type StringStorage } from '../../i18n';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';
import { runSimulation } from '../TopBar/simRun';
import {
  DEMO_ID,
  demoErrorHint,
  loadOnboarding,
  saveOnboarding,
  shouldShowWelcome,
  type OnboardingState,
} from './welcomeState';

/** localStorage as a StringStorage, or undefined when the DOM has none. */
function domStorage(): StringStorage | undefined {
  try {
    if (typeof localStorage === 'undefined') return undefined;
    return localStorage;
  } catch {
    return undefined;
  }
}

const NO_STORAGE: StringStorage = { getItem: () => null, setItem: () => {} };

export function WelcomeDialog() {
  const t = useT();
  const dir = useProjectStore((s) => s.dir);
  // Read once at mount: the dialog is a startup affordance, so a mid-session
  // preference change must not pop it back open.
  const [onboarding, setOnboarding] = useState<OnboardingState>(() =>
    loadOnboarding(domStorage() ?? NO_STORAGE),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorHint, setErrorHint] = useState<string | null>(null);

  const open = shouldShowWelcome({ dir, onboarding });

  const persist = (next: OnboardingState): void => {
    setOnboarding(next);
    saveOnboarding(domStorage() ?? NO_STORAGE, next);
  };

  // Escape / backdrop / Skip all mean the same thing: stop showing this.
  // Blocked while a demo is being created so a stray click cannot orphan it.
  const onSkip = (): void => {
    if (busy) return;
    persist({ dismissed: true });
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // onSkip closes over `busy`; re-binding on that change is the point.
  }, [open, busy]);

  if (!open) return null;

  const onStart = (): void => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setErrorHint(null);
    bridge.proj
      .createDemo({ demoId: DEMO_ID })
      .then(async (data) => {
        useProjectStore.getState().loadProject(data);
        // The board is on screen before the VM boots, so the user sees the
        // LED exist and then light up — the "first success" is visible, not
        // just reported by a toast.
        if (data.firmwareElf !== null) {
          await runSimulation(bridge.sim, { elfPath: data.firmwareElf, chip: data.netlist.chip });
        }
        toast.success(t('welcome.started'));
        setBusy(false);
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : String(err);
        const hint = demoErrorHint(message);
        setError(message);
        setErrorHint(
          hint === 'qemu'
            ? t('welcome.error.qemu')
            : hint === 'firmware'
              ? t('welcome.error.firmware')
              : t('welcome.error.generic'),
        );
        setBusy(false);
      });
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-slate-900/45 p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onSkip();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('welcome.title')}
        className="flex w-[560px] max-w-full flex-col overflow-hidden rounded-xl border border-bb-line bg-white shadow-2xl"
      >
        <header className="flex items-start gap-3 border-b border-bb-line px-5 py-4">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-bb-primary">
            <Icon name="chip" size={18} />
          </span>
          <div className="min-w-0">
            <h3 className="m-0 text-base font-semibold text-bb-ink">{t('welcome.title')}</h3>
            <p className="m-0 mt-1 text-xs leading-5 text-bb-muted">{t('welcome.subtitle')}</p>
          </div>
        </header>

        <div className="flex flex-col gap-3 px-5 py-4">
          {/* What the one click does, stated plainly — a beginner should not
              have to guess that a project folder is being created for them. */}
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {(['welcome.step1', 'welcome.step2', 'welcome.step3'] as const).map((key, i) => (
              <li key={key} className="flex items-start gap-2.5 text-xs leading-5 text-bb-ink">
                <span className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-bb-primary text-[10px] font-semibold text-white">
                  {i + 1}
                </span>
                {t(key)}
              </li>
            ))}
          </ol>

          {error !== null && (
            <div className="flex items-start gap-2 rounded border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              <Icon name="alert" size={14} className="mt-px shrink-0" />
              <span className="min-w-0">
                <span className="block font-semibold">{errorHint}</span>
                <span className="mt-1 block break-all text-[11px] leading-4 text-red-600/90">{error}</span>
              </span>
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-bb-line bg-slate-50/70 px-5 py-3">
          <Button variant="ghost" disabled={busy} onClick={onSkip}>
            {t('welcome.skip')}
          </Button>
          <Button
            variant="primary"
            className="h-9 px-4 text-xs font-semibold"
            busy={busy}
            onClick={onStart}
          >
            <Icon name="play" size={11} />
            {busy ? t('welcome.starting') : t('welcome.start')}
          </Button>
        </footer>
      </div>
    </div>
  );
}
