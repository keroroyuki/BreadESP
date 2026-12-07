// Onboarding P1 — the one place that decides whether the guide is on screen.
//
// Two surfaces need the same answer: the guide panel itself, and the centered
// empty-board card (which yields to the panel). Computing it twice would let
// them disagree — e.g. the card showing "add a part" while the panel already
// says the same thing, or neither showing after a dismissal.
import { useProjectStore } from '../../store/projectStore';
import { useSimulationStore } from '../../store/simulationStore';
import { useOnboardingStore } from '../../store/onboardingStore';
import { shouldShowWelcome } from '../Welcome/welcomeState';
import {
  currentStep,
  doneCount,
  shouldShowEmptyGuide,
  shouldShowGuide,
  type GuideState,
  type GuideStepId,
} from './guideSteps';

export interface GuideView {
  state: GuideState;
  /** The panel belongs on screen right now. */
  visible: boolean;
  /** The centered empty-board card belongs on screen right now. */
  emptyGuideVisible: boolean;
  /** Step to highlight, or null when everything is done. */
  active: GuideStepId | null;
  done: number;
}

export function useGuide(): GuideView {
  const dir = useProjectStore((s) => s.dir);
  const partCount = useProjectStore((s) => s.netlist.peripherals.length);
  const wireCount = useProjectStore((s) => s.netlist.wires.length);
  const firmwareElf = useProjectStore((s) => s.firmwareElf);
  const status = useSimulationStore((s) => s.status);
  const dismissed = useOnboardingStore((s) => s.dismissed);
  const guideDismissed = useOnboardingStore((s) => s.guideDismissed);

  const state: GuideState = { dir, partCount, wireCount, firmwareElf, status };
  const welcomeOpen = shouldShowWelcome({ dir, onboarding: { dismissed, guideDismissed } });
  const visible = shouldShowGuide({ state, guideDismissed, welcomeOpen });

  return {
    state,
    visible,
    emptyGuideVisible: shouldShowEmptyGuide({ partCount, guideVisible: visible }),
    active: currentStep(state),
    done: doneCount(state),
  };
}
