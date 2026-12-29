---
title: 01 · Quick Start
description: Install BreadESP, fetch the QEMU binaries, launch the app, and get to know the interface.
---

# 01 · Quick Start

> This tutorial walks you through running BreadESP on your machine and getting to know each area of the main window. About 10 minutes.

## Requirements

- **Node.js ≥ 22.12** and **pnpm ≥ 9**.
- Desktop platforms: Windows / macOS / Linux.
- Optional: `xtensa-esp-elf-gdb` (esp-gdb 17.x, used for debugging; see [Debugging Workflow](03-debugging.md)).

## Install and launch

```bash
pnpm install       # install workspace dependencies
pnpm fetch-qemu    # download the QEMU-ESP32 binaries into packages/sim-core/bin/ (on demand, not committed)
pnpm dev           # launch the Electron dev shell (main process + Vite renderer)
```

`pnpm fetch-qemu` resolves the pinned espressif/qemu release asset for the current host platform, verifies its SHA-256, and then unzips it; the binaries are never committed (PRD §5, §10.6).

> Windows installer users (`BreadESP-Setup-*.exe`) can skip the commands above: the installer bundles QEMU and the example firmwares, so double-clicking the app is enough.

## First launch: the welcome dialog

On a cold start (no project open yet), a **welcome dialog** appears in the middle of the window:

- **"Start the demo"**: BreadESP creates a blink demo project under `Documents / BreadESP / demos` with the LED already wired, imports the bundled firmware, and starts the simulation — no path to type. Within seconds the LED blinks on the 3D breadboard and the serial console prints `Hello ESP32`. If starting fails (for example, QEMU is missing), the dialog tells you what to do next.
- **"I will build it myself"** (or press Esc, or click the backdrop): closes the dialog so you can follow [02 · First Project](02-first-project.md) and build a project from scratch.

Once dismissed, the welcome dialog never shows again; you can still create a `blink-led` project yourself at any time to replay the demo.

## Get to know the main window

| Area | Contents |
|---|---|
| Top bar | Brand and simulation status light; project group (project directory field, **New / Open / Save**, plus Save as / Close behind the "⋯" menu); **Firmware** panel (loaded firmware, external project, bundled examples); simulation controls (**Run / Pause / Resume**, Reset, speed 0.1x–10x, Undo / Redo); on the far right the left/right panel toggles, Help `?` and the 中文 / English switch |
| Left column | **Parts library** (collapsible as a whole; search box; click to add, or drag onto the board) + the **Peripheral catalog** below (local third-party peripheral packages) |
| Center | **Circuit workbench**: the header shows the chip model and part/wire counts, with the 2D / 3D switch on the right (3D by default); the five-step **Getting started** panel sits in the top-right corner of the canvas (see below) |
| Right | **Properties / Debug** segmented switch (hide the whole panel from the top bar) |
| Bottom | Four instrument panels — **Serial, Scope, Screen, Wave gen**: collapse the dock as a whole or toggle each panel individually |

- **3D view**: drag empty space to orbit, wheel to zoom, right-drag to pan; drag a part to move it (grid snapping); click a pin and then an MCU pin to wire them. The camera controls in the bottom-right corner offer zoom in / zoom out, top view and reset 3D view; the controls hint in the bottom-left corner expands or collapses. **Input parts are operable right in 3D**: click a button, click a knob (Shift+click reverses it), double-click the microphone to start/stop recording.
- **2D view**: the wheel zooms around the pointer (25%–300%) and dragging empty space pans; it shares the same netlist and layout as 3D, so you can switch back and forth at any time.
- **Getting started guide**: the panel in the top-right corner of the canvas ticks five steps from **real project state** — create or open a project → add a part → wire it up → import firmware → run the simulation. There is no "next" button: when the state regresses (for example, you delete the last part) the matching step un-ticks; once all 5/5 are done the panel disappears on its own. It can be collapsed, or dismissed for good with ×.
- **Shortcuts**: click `?` on the far right of the top bar to see every keyboard and mouse action.

## Verify the installation (optional)

```bash
pnpm typecheck   # typecheck the whole repository
pnpm test        # all tests (real-QEMU e2e tests are gated and skipped when binaries are missing)
```

## Next steps

- [02 · First Project: A Lit LED](02-first-project.md) — from creating a project to the LED lighting up and going dark with the firmware.
- For in-depth usage of each panel, see [04 · Built-in Peripherals Reference](04-peripherals.md).

## FAQ

- **`pnpm dev` reports that QEMU cannot be found**: run `pnpm fetch-qemu` first; or point the environment variable
  `BREADESP_QEMU_BIN` at an existing `qemu-system-xtensa`.
- **"Start the demo" in the welcome dialog reports an error**: follow the next-step hint shown in the dialog — if QEMU is missing, run `pnpm fetch-qemu` or use the installer that bundles the engine; if the firmware does not match, reinstall the app.
- **The debugger will not connect**: you need esp-gdb 17.x and must set `BREADESP_GDB_BIN`; the register-layout difference between esp-gdb 17.x and the QEMU
  stub is corrected automatically by the Bridge via `XTENSA_GNU_CONFIG` (see
  the prerequisites section of the [DAP adapter guide](../dap.md)).
- **The simulation is not real-time**: BreadESP uses a logical clock (QEMU virtual time) and does not guarantee alignment with wall-clock
  time (PRD §4.3); audio peripherals use a separate real sampling-rate clock.
