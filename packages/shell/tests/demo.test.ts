// Onboarding P0 — demo registry unit tests. All pure: no fs, no electron.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DEMO_ID,
  DEMOS,
  DEMO_DIR_ATTEMPTS,
  demoDirName,
  demoDirStamp,
  findDemo,
} from '../src/project/demo.js';
import { templatesForChip } from '@breadesp/netlist';

describe('demo registry', () => {
  it('every demo names a template its chip actually supports', () => {
    for (const demo of DEMOS) {
      const ids = templatesForChip(demo.chip).map((t) => t.id);
      expect(ids, `demo ${demo.id}`).toContain(demo.template);
    }
  });

  it('the default demo id resolves to a registered demo', () => {
    expect(findDemo(DEFAULT_DEMO_ID)).toBeDefined();
  });

  it('unknown ids are undefined, not a throw', () => {
    expect(findDemo('nope')).toBeUndefined();
    expect(findDemo('')).toBeUndefined();
  });

  it('demo ids are directory-safe (no separators, no traversal)', () => {
    for (const demo of DEMOS) {
      expect(demo.id).toMatch(/^[a-z0-9-]+$/);
    }
  });
});

describe('demoDirStamp', () => {
  it('formats a sortable, filesystem-safe local timestamp', () => {
    // 2026-12-07 14:48:00 local time.
    const stamp = demoDirStamp(new Date(2026, 11, 7, 14, 48, 0).getTime());
    expect(stamp).toBe('20261207-144800');
  });

  it('zero-pads every field so names sort chronologically', () => {
    const stamp = demoDirStamp(new Date(2026, 0, 2, 3, 4, 5).getTime());
    expect(stamp).toBe('20260102-030405');
  });
});

describe('demoDirName', () => {
  const now = new Date(2026, 11, 7, 14, 48, 0).getTime();

  it('attempt 0 is the bare id + stamp', () => {
    expect(demoDirName('blink', now)).toBe('blink-20261207-144800');
    expect(demoDirName('blink', now, 0)).toBe('blink-20261207-144800');
  });

  it('later attempts append a suffix so same-second demos cannot collide', () => {
    expect(demoDirName('blink', now, 1)).toBe('blink-20261207-144800-2');
    expect(demoDirName('blink', now, 2)).toBe('blink-20261207-144800-3');
  });

  it('every attempt in range yields a distinct name', () => {
    const names = new Set<string>();
    for (let i = 0; i < DEMO_DIR_ATTEMPTS; i++) names.add(demoDirName('blink', now, i));
    expect(names.size).toBe(DEMO_DIR_ATTEMPTS);
  });
});
