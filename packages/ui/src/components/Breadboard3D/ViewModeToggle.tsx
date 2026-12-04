// Canvas mode switcher (3D step 1): floats over whichever canvas is mounted, so
// the user can compare the same project in 2D and 3D at any time. Both views
// share the project/selection/simulation stores — switching only changes which
// renderer draws them.
import { useT } from '../../i18n';
import { useViewModeStore, type CanvasMode } from '../../store/viewModeStore';

const MODES: readonly CanvasMode[] = ['2d', '3d'];

export function ViewModeToggle() {
  const mode = useViewModeStore((s) => s.mode);
  const setMode = useViewModeStore((s) => s.setMode);
  const t = useT();
  return (
    <div
      className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5"
      title={t('canvas.view.mode')}
      role="group"
      aria-label={t('canvas.view.mode')}
    >
      {MODES.map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => setMode(m)}
          className={
            'h-6 min-w-10 cursor-pointer select-none rounded-md px-2.5 text-[10px] font-medium transition-all ' +
            (mode === m ? 'bg-white text-bb-primary shadow-sm ring-1 ring-slate-200/70' : 'text-bb-muted hover:text-bb-ink')
          }
        >
          {m === '2d' ? t('canvas.view.mode2d') : t('canvas.view.mode3d')}
        </button>
      ))}
    </div>
  );
}
