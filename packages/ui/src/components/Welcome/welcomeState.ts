// Onboarding P0 — pure state for the first-run welcome dialog.
//
// The dialog itself stays a thin component: when to show it, how to persist
// the "don't show again" choice and how to classify a failed demo start all
// live here so they are unit-testable without a DOM (same split as
// wizardDraft.ts / dockPrefs.ts).
import type { StringStorage } from '../../i18n';

export const ONBOARDING_STORAGE_KEY = 'breadesp.onboarding.v1';

export interface OnboardingState {
  /** The user asked never to see the welcome dialog again. */
  dismissed: boolean;
  /** P1: the user closed the step-by-step guide panel for good. */
  guideDismissed: boolean;
}

export const DEFAULT_ONBOARDING: OnboardingState = { dismissed: false, guideDismissed: false };

/** The demo the primary button starts. Mirrors shell/src/project/demo.ts. */
export const DEMO_ID = 'blink';

/**
 * Read persisted state. A missing, malformed or non-object value degrades to
 * "not dismissed" — a corrupted preference must never hide the onboarding
 * (and must never throw during startup).
 *
 * Each flag is read independently, so a value written by P0 (which had no
 * `guideDismissed`) still loads and simply leaves the guide visible.
 */
export function parseOnboarding(raw: string | null): OnboardingState {
  if (raw === null) return { ...DEFAULT_ONBOARDING };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object') return { ...DEFAULT_ONBOARDING };
    const flags = parsed as { dismissed?: unknown; guideDismissed?: unknown };
    return {
      dismissed: flags.dismissed === true,
      guideDismissed: flags.guideDismissed === true,
    };
  } catch {
    return { ...DEFAULT_ONBOARDING };
  }
}

/** Serialize for storage; `v` leaves room to migrate the shape later. */
export function serializeOnboarding(state: OnboardingState): string {
  return JSON.stringify({
    v: 1,
    dismissed: state.dismissed,
    guideDismissed: state.guideDismissed,
  });
}

/** Storage read with the throwing-getItem guard (private mode / blocked storage). */
export function loadOnboarding(storage: StringStorage): OnboardingState {
  try {
    return parseOnboarding(storage.getItem(ONBOARDING_STORAGE_KEY));
  } catch {
    return { ...DEFAULT_ONBOARDING };
  }
}

/** Storage write; a quota error must not break the dialog. */
export function saveOnboarding(storage: StringStorage, state: OnboardingState): void {
  try {
    storage.setItem(ONBOARDING_STORAGE_KEY, serializeOnboarding(state));
  } catch {
    // ignore
  }
}

/**
 * Show the dialog only on a cold start: nothing open and not dismissed.
 * Once a project is open — demo or not — the workbench is the interface.
 */
export function shouldShowWelcome(input: { dir: string | null; onboarding: OnboardingState }): boolean {
  return input.dir === null && !input.onboarding.dismissed;
}

/**
 * Which actionable hint a failed demo start deserves. Codes come from the
 * Bridge; matching on them (not on prose) keeps the hint stable when the
 * underlying message wording changes.
 */
export type DemoErrorHint = 'qemu' | 'firmware' | 'generic';

export function demoErrorHint(message: string): DemoErrorHint {
  if (message.includes('[BB-100]')) return 'qemu';
  if (message.includes('[BB-101]')) return 'firmware';
  return 'generic';
}
