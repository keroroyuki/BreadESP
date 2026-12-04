// 3D view step 2: which peripheral kinds have a bespoke model.
//
// Pure data on purpose — the coverage contract is unit-tested in the node test
// environment (no WebGL), and it stays independent of the React components that
// pull three.js in. Adding a peripheral kind without a model does not break the
// app (it falls back to the generic body); the test tells the author to make that
// decision explicitly instead of silently shipping a grey blob.
export const MODELLED_KINDS = [
  'led',
  'button',
  'buzzer',
  'speaker',
  'ssd1306',
  'st7789',
  'oscilloscope',
  'mic',
  'knob',
  'sht30',
] as const;

export type ModelledKind = (typeof MODELLED_KINDS)[number];

/** 'generic' is the fallback body used for kinds without a bespoke model. */
export type ModelKey = ModelledKind | 'generic';

/** Model key for a kind: its own when modelled, otherwise the generic fallback. */
export function modelKeyFor(kind: string): ModelKey {
  return (MODELLED_KINDS as readonly string[]).includes(kind) ? (kind as ModelledKind) : 'generic';
}

/** Presentation-only dimensions. They never enter layout.json or the netlist. */
export interface ModelVisual {
  /** Selection halo size on the board plane (world units). */
  footprint: [width: number, depth: number];
  /** Height above the board at which the nameplate floats. */
  labelHeight: number;
}

export const MODEL_VISUALS: Record<ModelKey, ModelVisual> = {
  led: { footprint: [26, 26], labelHeight: 24 },
  button: { footprint: [30, 30], labelHeight: 26 },
  buzzer: { footprint: [40, 40], labelHeight: 26 },
  speaker: { footprint: [40, 40], labelHeight: 24 },
  ssd1306: { footprint: [50, 36], labelHeight: 20 },
  st7789: { footprint: [56, 56], labelHeight: 20 },
  oscilloscope: { footprint: [80, 52], labelHeight: 44 },
  mic: { footprint: [32, 32], labelHeight: 20 },
  knob: { footprint: [30, 30], labelHeight: 34 },
  sht30: { footprint: [40, 32], labelHeight: 20 },
  generic: { footprint: [40, 32], labelHeight: 22 },
};
