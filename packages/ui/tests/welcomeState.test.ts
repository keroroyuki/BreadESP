// Onboarding P0 — welcome dialog state: persistence tolerance, when the
// dialog may appear, and how a failed demo start is classified.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ONBOARDING,
  DEMO_ID,
  ONBOARDING_STORAGE_KEY,
  demoErrorHint,
  loadOnboarding,
  parseOnboarding,
  saveOnboarding,
  serializeOnboarding,
  shouldShowWelcome,
} from '../src/components/Welcome/welcomeState';
import type { StringStorage } from '../src/i18n';

function fakeStorage(initial: Record<string, string> = {}): StringStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe('parseOnboarding', () => {
  it('treats a missing value as not dismissed (first run)', () => {
    expect(parseOnboarding(null)).toEqual(DEFAULT_ONBOARDING);
  });

  it('round-trips a serialized state', () => {
    expect(parseOnboarding(serializeOnboarding({ dismissed: true, guideDismissed: false }))).toEqual({
      dismissed: true,
      guideDismissed: false,
    });
    expect(parseOnboarding(serializeOnboarding({ dismissed: false, guideDismissed: true }))).toEqual({
      dismissed: false,
      guideDismissed: true,
    });
  });

  it('degrades to not-dismissed on corrupted or non-object values', () => {
    // A broken preference must never hide the onboarding.
    for (const raw of ['', '{', 'null', '42', '"x"', '[]', '{}']) {
      expect(parseOnboarding(raw), raw).toEqual(DEFAULT_ONBOARDING);
    }
  });

  it('only accepts a real boolean true as dismissed', () => {
    expect(parseOnboarding('{"dismissed":"true"}')).toEqual(DEFAULT_ONBOARDING);
    expect(parseOnboarding('{"dismissed":1}')).toEqual(DEFAULT_ONBOARDING);
    expect(parseOnboarding('{"dismissed":true}')).toEqual({
      dismissed: true,
      guideDismissed: false,
    });
  });

  it('reads the two flags independently', () => {
    expect(parseOnboarding('{"dismissed":true,"guideDismissed":true}')).toEqual({
      dismissed: true,
      guideDismissed: true,
    });
    expect(parseOnboarding('{"dismissed":false,"guideDismissed":true}')).toEqual({
      dismissed: false,
      guideDismissed: true,
    });
  });

  it('loads a P0-era value that predates guideDismissed', () => {
    // P0 wrote only `dismissed`; such a value must still load and must leave
    // the P1 guide visible rather than silently hiding it.
    expect(parseOnboarding('{"v":1,"dismissed":true}')).toEqual({
      dismissed: true,
      guideDismissed: false,
    });
  });

  it('only accepts a real boolean true as guideDismissed', () => {
    expect(parseOnboarding('{"guideDismissed":"true"}')).toEqual(DEFAULT_ONBOARDING);
    expect(parseOnboarding('{"guideDismissed":1}')).toEqual(DEFAULT_ONBOARDING);
  });
});

describe('onboarding persistence', () => {
  it('saves and loads round-trip under the versioned key', () => {
    const s = fakeStorage();
    saveOnboarding(s, { dismissed: true, guideDismissed: true });
    expect(s.data.get(ONBOARDING_STORAGE_KEY)).toBe(
      serializeOnboarding({ dismissed: true, guideDismissed: true }),
    );
    expect(loadOnboarding(s)).toEqual({ dismissed: true, guideDismissed: true });
  });

  it('a throwing getItem is treated as nothing stored', () => {
    const broken: StringStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {},
    };
    expect(loadOnboarding(broken)).toEqual(DEFAULT_ONBOARDING);
  });

  it('a throwing setItem does not throw', () => {
    const broken: StringStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(() => saveOnboarding(broken, { dismissed: true, guideDismissed: false })).not.toThrow();
  });
});

describe('shouldShowWelcome', () => {
  it('shows only on a cold start with nothing open', () => {
    expect(shouldShowWelcome({ dir: null, onboarding: { dismissed: false, guideDismissed: false } })).toBe(true);
  });

  it('never shows while a project is open — demo or not', () => {
    expect(shouldShowWelcome({ dir: '/tmp/demo', onboarding: { dismissed: false, guideDismissed: false } })).toBe(false);
  });

  it('never shows once dismissed', () => {
    expect(shouldShowWelcome({ dir: null, onboarding: { dismissed: true, guideDismissed: false } })).toBe(false);
  });

  it('ignores the guide flag — dismissing the guide is not dismissing the dialog', () => {
    expect(shouldShowWelcome({ dir: null, onboarding: { dismissed: false, guideDismissed: true } })).toBe(true);
  });
});

describe('demoErrorHint', () => {
  it('maps the missing-QEMU code to the engine hint', () => {
    expect(demoErrorHint("[BB-100] no usable qemu-system-xtensa for chip 'esp32'")).toBe('qemu');
  });

  it('maps the firmware gate code to the firmware hint', () => {
    expect(demoErrorHint('[BB-101] firmware ELF /x/blink.elf rejected: wrong machine')).toBe('firmware');
  });

  it('falls back to generic for anything else', () => {
    expect(demoErrorHint('[BB-124] project already exists at /x')).toBe('generic');
    expect(demoErrorHint('boom')).toBe('generic');
  });
});

describe('DEMO_ID', () => {
  it('names a demo the shell registry ships', () => {
    // Kept in sync with shell/src/project/demo.ts DEFAULT_DEMO_ID; a mismatch
    // would surface as [BB-133] at runtime, so assert the literal here.
    expect(DEMO_ID).toBe('blink');
  });
});
