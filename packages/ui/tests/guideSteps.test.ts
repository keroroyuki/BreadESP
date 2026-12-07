// Onboarding P1 — guide step rules: what counts as done, which step is
// current, and when each surface may appear. All pure, no DOM.
import { describe, expect, it } from 'vitest';
import {
  GUIDE_STEPS,
  currentStep,
  doneCount,
  shouldShowEmptyGuide,
  shouldShowGuide,
  stepDone,
  type GuideState,
} from '../src/components/Guide/guideSteps';

/** A state where nothing has been done yet. */
const blank: GuideState = {
  dir: null,
  partCount: 0,
  wireCount: 0,
  firmwareElf: null,
  status: 'idle',
};

/** Every step satisfied — what the P0 demo arrives with. */
const complete: GuideState = {
  dir: '/tmp/demo',
  partCount: 1,
  wireCount: 1,
  firmwareElf: '/tmp/demo/firmware.elf',
  status: 'running',
};

describe('stepDone', () => {
  it('nothing is done on a blank board', () => {
    for (const step of GUIDE_STEPS) expect(stepDone(step, blank), step).toBe(false);
  });

  it('everything is done once a circuit is built and running', () => {
    for (const step of GUIDE_STEPS) expect(stepDone(step, complete), step).toBe(true);
  });

  it('needs a project before the project step counts', () => {
    expect(stepDone('project', { ...blank, dir: '/tmp/p' })).toBe(true);
    expect(stepDone('project', blank)).toBe(false);
  });

  it('counts a part and a wire independently', () => {
    expect(stepDone('part', { ...blank, partCount: 1 })).toBe(true);
    expect(stepDone('wire', { ...blank, partCount: 1 })).toBe(false);
    expect(stepDone('wire', { ...blank, wireCount: 2 })).toBe(true);
  });

  it('requires an imported firmware path, not merely a project', () => {
    // A project with no ELF must not tick the firmware step: running it would
    // only produce the "import firmware first" warning.
    expect(stepDone('firmware', { ...blank, dir: '/tmp/p' })).toBe(false);
    expect(stepDone('firmware', { ...blank, dir: '/tmp/p', firmwareElf: '/x/firmware.elf' })).toBe(true);
  });

  it('counts paused as run, but not loaded', () => {
    // `loaded` is the VM booted but never started — exactly the state the run
    // step exists to move out of.
    expect(stepDone('run', { ...blank, status: 'loaded' })).toBe(false);
    expect(stepDone('run', { ...blank, status: 'running' })).toBe(true);
    expect(stepDone('run', { ...blank, status: 'paused' })).toBe(true);
  });

  it('does not count idle, stopped or error as run', () => {
    for (const status of ['idle', 'stopped', 'error'] as const) {
      expect(stepDone('run', { ...blank, status }), status).toBe(false);
    }
  });

  it('un-checks a step when its state stops being true', () => {
    // The guide reports what is true now: removing the last part reopens the
    // part step rather than leaving a stale tick.
    expect(stepDone('part', { ...complete, partCount: 0 })).toBe(false);
    expect(stepDone('run', { ...complete, status: 'stopped' })).toBe(false);
  });
});

describe('currentStep', () => {
  it('starts at the project step on a blank board', () => {
    expect(currentStep(blank)).toBe('project');
  });

  it('advances to the first incomplete step', () => {
    expect(currentStep({ ...blank, dir: '/tmp/p' })).toBe('part');
    expect(currentStep({ ...blank, dir: '/tmp/p', partCount: 1 })).toBe('wire');
    expect(currentStep({ ...blank, dir: '/tmp/p', partCount: 1, wireCount: 1 })).toBe('firmware');
    expect(
      currentStep({ ...blank, dir: '/tmp/p', partCount: 1, wireCount: 1, firmwareElf: '/x.elf' }),
    ).toBe('run');
  });

  it('is null once everything is done', () => {
    expect(currentStep(complete)).toBeNull();
  });

  it('names the earliest gap even when later steps are already satisfied', () => {
    // Steps complete independently: a user who wired parts before creating a
    // project still gets both ticked, and the panel points at the project.
    const outOfOrder: GuideState = { ...complete, dir: null };
    expect(stepDone('wire', outOfOrder)).toBe(true);
    expect(currentStep(outOfOrder)).toBe('project');
  });
});

describe('doneCount', () => {
  it('counts 0 on a blank board and all on a finished one', () => {
    expect(doneCount(blank)).toBe(0);
    expect(doneCount(complete)).toBe(GUIDE_STEPS.length);
  });

  it('counts partial progress', () => {
    expect(doneCount({ ...blank, dir: '/tmp/p', partCount: 1 })).toBe(2);
  });
});

describe('shouldShowGuide', () => {
  it('shows while steps remain', () => {
    expect(shouldShowGuide({ state: blank, guideDismissed: false, welcomeOpen: false })).toBe(true);
  });

  it('hides itself once every step is satisfied', () => {
    expect(shouldShowGuide({ state: complete, guideDismissed: false, welcomeOpen: false })).toBe(false);
  });

  it('hides when dismissed', () => {
    expect(shouldShowGuide({ state: blank, guideDismissed: true, welcomeOpen: false })).toBe(false);
  });

  it('hides while the first-run dialog is up', () => {
    // Two onboarding surfaces on a cold start would compete for the same eye.
    expect(shouldShowGuide({ state: blank, guideDismissed: false, welcomeOpen: true })).toBe(false);
  });

  it('stays hidden after a dismissal even if steps reopen', () => {
    const regressed: GuideState = { ...complete, partCount: 0 };
    expect(shouldShowGuide({ state: regressed, guideDismissed: true, welcomeOpen: false })).toBe(false);
  });
});

describe('shouldShowEmptyGuide', () => {
  it('shows on an empty board when the panel is not up', () => {
    expect(shouldShowEmptyGuide({ partCount: 0, guideVisible: false })).toBe(true);
  });

  it('yields to the guide panel, whose steps already cover it', () => {
    expect(shouldShowEmptyGuide({ partCount: 0, guideVisible: true })).toBe(false);
  });

  it('never shows once a part is on the board', () => {
    expect(shouldShowEmptyGuide({ partCount: 1, guideVisible: false })).toBe(false);
    expect(shouldShowEmptyGuide({ partCount: 1, guideVisible: true })).toBe(false);
  });
});
