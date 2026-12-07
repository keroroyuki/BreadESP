// Onboarding state shared by the welcome dialog (P0) and the guide panel (P1).
//
// Both surfaces read the same two flags and must see each other's writes: if
// the guide panel dismisses itself while the empty-board card still believes
// the guide is up, an empty board ends up with no guidance at all. A store
// keeps one copy; localStorage stays the persistence layer, behind the pure
// parse/serialize helpers in welcomeState.ts.
import { create } from 'zustand';
import type { StringStorage } from '../i18n';
import {
  loadOnboarding,
  saveOnboarding,
  type OnboardingState,
} from '../components/Welcome/welcomeState';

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

const storage = (): StringStorage => domStorage() ?? NO_STORAGE;

interface OnboardingStore extends OnboardingState {
  /** Cold-start dialog: the user asked not to see it again. */
  dismissWelcome: () => void;
  /** Guide panel: the user closed the checklist for good. */
  dismissGuide: () => void;
}

/** Hydrated once at module load — these are startup preferences, not session state. */
export const useOnboardingStore = create<OnboardingStore>((set, get) => ({
  ...loadOnboarding(storage()),
  dismissWelcome: () => {
    const next: OnboardingState = { ...get(), dismissed: true };
    set(next);
    saveOnboarding(storage(), next);
  },
  dismissGuide: () => {
    const next: OnboardingState = { ...get(), guideDismissed: true };
    set(next);
    saveOnboarding(storage(), next);
  },
}));
