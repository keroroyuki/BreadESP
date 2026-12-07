// Onboarding P0 (PRD §F-PROJ-1/§F-PROJ-2) — one-click demo projects.
//
// A demo is a template board plus the bundled golden firmware that drives it.
// The renderer never supplies a path: the main process picks a unique
// directory, builds the template, imports the ELF and returns the validated
// project, so a first-run user needs zero path input (see handlers.ts
// `proj:createDemo`).
//
// Everything here is pure — no fs, no electron — so it is unit-testable and
// the handler owns all I/O.
import type { ChipKind } from '@breadesp/netlist';

export interface DemoDefinition {
  /** Stable id; also the directory-name prefix. Registry-controlled, never user input. */
  id: string;
  chip: ChipKind;
  /** @breadesp/netlist template id that builds the board. */
  template: string;
  /** Bundled example firmware file name (packages/sim-core/fixtures/examples.json). */
  firmware: string;
}

/**
 * The demos a first-run user can start from. P0 ships exactly one — the
 * classic blink — because "see the LED flash within 30 seconds" is the whole
 * point; more cards are additive here (P2).
 */
export const DEMOS: readonly DemoDefinition[] = [
  { id: 'blink', chip: 'esp32', template: 'blink-led', firmware: 'blink.elf' },
];

/** Demo started when the renderer does not name one. */
export const DEFAULT_DEMO_ID = 'blink';

/** Lookup by id. Unknown ids return undefined — the handler turns that into [BB-133]. */
export function findDemo(id: string): DemoDefinition | undefined {
  return DEMOS.find((d) => d.id === id);
}

/**
 * `20261207-144800` — sortable, filesystem-safe and locale-independent
 * (a localized stamp would produce different directory names per machine).
 */
export function demoDirStamp(now: number): string {
  const d = new Date(now);
  const p = (n: number): string => String(n).padStart(2, '0');
  return (
    `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}` +
    `-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
  );
}

/**
 * Directory name for one attempt. Attempt 0 is `<id>-<stamp>`; later attempts
 * append `-<n+1>` so two demos started inside the same second cannot collide
 * with ProjectManager's "project already exists" guard ([BB-124]).
 */
export function demoDirName(demoId: string, now: number, attempt = 0): string {
  const base = `${demoId}-${demoDirStamp(now)}`;
  return attempt <= 0 ? base : `${base}-${attempt + 1}`;
}

/** How many names to try before giving up on a free directory. */
export const DEMO_DIR_ATTEMPTS = 20;
