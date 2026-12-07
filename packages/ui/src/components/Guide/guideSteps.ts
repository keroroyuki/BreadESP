// Onboarding P1 — the five-step first-project guide, as pure rules.
//
// Every step is judged from real app state, never from a "next" button: the
// panel is a live checklist, so a user cannot click through it without
// actually doing the thing. That also means a step can un-check when the
// state it describes stops being true (delete the last part and "add a part"
// is open again) — the guide reports what is true now, not what was once
// reached.
//
// The rules live here, free of React and the DOM, because packages/ui only has
// logic tests (no component rendering tests) — same split as welcomeState.ts,
// wizardDraft.ts and dockPrefs.ts.
import type { SimStatus } from '../../store/simulationStore';

/**
 * Ordered for reading, not enforced: steps complete independently, so a user
 * who wires two parts before creating a project still gets both ticked. The
 * order is the order a beginner naturally meets them in.
 */
export type GuideStepId = 'project' | 'part' | 'wire' | 'firmware' | 'run';

export const GUIDE_STEPS: readonly GuideStepId[] = ['project', 'part', 'wire', 'firmware', 'run'];

/**
 * The slice of app state the guide reads. Plain data on purpose: the panel
 * passes values it already subscribes to, and tests state a scenario directly
 * instead of building stores.
 */
export interface GuideState {
  /** Open project directory, else null. Firmware import needs one ([BB-124]). */
  dir: string | null;
  partCount: number;
  wireCount: number;
  /** Absolute path of the imported firmware, else null. */
  firmwareElf: string | null;
  status: SimStatus;
}

/**
 * Whether one step is satisfied right now.
 *
 * `run` counts `paused` as done: pausing is something you do to a simulation
 * that is already running. `loaded` does not count — the VM is up but was
 * never started, which is exactly the state the step exists to move out of.
 */
export function stepDone(step: GuideStepId, state: GuideState): boolean {
  switch (step) {
    case 'project':
      return state.dir !== null;
    case 'part':
      return state.partCount > 0;
    case 'wire':
      return state.wireCount > 0;
    case 'firmware':
      return state.firmwareElf !== null;
    case 'run':
      return state.status === 'running' || state.status === 'paused';
  }
}

/** The first incomplete step — what the panel highlights — or null when all are done. */
export function currentStep(state: GuideState): GuideStepId | null {
  return GUIDE_STEPS.find((step) => !stepDone(step, state)) ?? null;
}

export function doneCount(state: GuideState): number {
  return GUIDE_STEPS.filter((step) => stepDone(step, state)).length;
}

/**
 * Whether the guide panel should be on screen.
 *
 * It hides itself once every step is done: the guide exists to name the next
 * action, and a finished circuit has none. That is also why the P0 demo never
 * shows it — the demo arrives with all five already satisfied.
 *
 * `welcomeOpen` suppresses it while the first-run dialog is up, so a cold
 * start never stacks two onboarding surfaces.
 */
export function shouldShowGuide(input: {
  state: GuideState;
  guideDismissed: boolean;
  welcomeOpen: boolean;
}): boolean {
  if (input.guideDismissed || input.welcomeOpen) return false;
  return currentStep(input.state) !== null;
}

/**
 * Whether the centered "build your circuit in 3 steps" card belongs on an
 * empty board.
 *
 * Its three steps (add a part, wire it, press play) are a subset of the guide
 * panel's five, so showing both would put two onboarding surfaces on one
 * empty board. The card is the fallback for a user who dismissed the guide;
 * the panel is the state-driven version and wins while it is up.
 */
export function shouldShowEmptyGuide(input: { partCount: number; guideVisible: boolean }): boolean {
  return input.partCount === 0 && !input.guideVisible;
}
