---
title: 03 · Debugging Workflow
description: GDB debugging panel: breakpoints, stepping, variables and registers, conditional breakpoints, and watchpoints.
---

# 03 · Debugging Workflow

> BreadESP's debugging path: QEMU starts frozen with `-S` and exposes a GDB stub; the Bridge's
> `GdbBridge` attaches over GDB/MI, and the UI debugging panel is driven through `dbg:*` IPC (see
> [architecture.md §4](../architecture.md) for the architecture). This tutorial uses `blink.elf` to demonstrate the complete flow.

## 0. Prerequisites

- Install **esp-gdb 17.x** (the ESP-IDF toolchain ships `xtensa-esp-elf-gdb`), and set its path in the
  environment variable `BREADESP_GDB_BIN`.
- No manual register-layout configuration is needed: esp-gdb 17.x's built-in Xtensa layout does not match the espressif QEMU
  stub (the typical error is `Remote 'g' packet reply is too long`); GdbBridge automatically points to
  `<gdb>/lib/xtensa_<chip>.so` according to the chip (`XTENSA_GNU_CONFIG`; an explicit value you set takes precedence).

## 1. Attach the debugger

1. Open the project from [the previous tutorial](02-first-project.md) (`blink.elf` already imported), click **Run** on the top bar
   (or pause the simulation after it has loaded).
2. Switch the right-hand panel to the **Debug** segment (**Properties | Debug**) and click **Attach** (`dbg:connect` attaches lazily — the stub port and
   firmware path are remembered by the main process, so the renderer process does not need to care).
3. State machine: not attached → connecting → stopped ⇄ running; asynchronous stops are pushed to the panel via `dbg:stopped`,
   and a "stopped: reason @ function" notice appears above the controls. Click **Detach** to disconnect.

## 2. Breakpoints and stepping

The debug panel is laid out in the order of a debugging session: connect → run controls → breakpoints → watchpoints →
watch / variables / registers.

- **Function breakpoints**: enter `app_main` (the default) in the **Breakpoints** input and click **Set** — GDB/MI `-break-insert`
  resolves the symbol and lands on the function entry address.
- **Address breakpoints**: addresses of the form `*0x4008....` are supported as well.
- **Stepping**: **Continue** (`-exec-continue`), **Step In** (instruction-level `-exec-step-instruction`),
  **Step Over**. When stopped at a breakpoint, the panel shows the stopped frame (function name/address).
- The trash button on each breakpoint removes it, and **Clear** removes all of them; the breakpoint list shows
  `if (...)` and the `watch` marker inline.

> `blink.elf` ships hand-built DWARF4 debug information: `app_main`'s local variables live in registers,
> while the global variable `led_state` lives in memory — both kinds of locations can be read for real.

## 3. Variables and registers

When stopped, the panel refreshes automatically:

- **Variables**: the current frame's local variables and arguments from `-stack-list-variables --simple-values`;
- **Registers**: the full register set paired from `-data-list-register-names/values`;
- **Watch (globals/expressions)**: enter any expression (e.g. `led_state`) to evaluate it via
  `-data-evaluate-expression`; results appear in a list below the input.

## 4. Conditional breakpoints and watchpoints (P4.4)

- **Conditional breakpoints**: fill in a **condition** expression (e.g. `led_state == 1`) in the second input of the
  Breakpoints area (placeholder "condition (e.g. remaining == 0)") and click **If** or press Enter — this creates a
  conditional breakpoint at the location in the first input (a symbol or address) (GDB/MI `-break-insert -c` /
  `-break-condition`).
- **Watchpoints**: enter an expression (e.g. `led_state`) in the Watchpoints area, choose the `write` (default)/`read`/`access` mode
  in the dropdown, and click **Add** (`-break-watch [-r|-a]`). When a data change hits, it stops as a `watchpoint-trigger` and reaches the panel
  through the same `dbg:stopped` push.
- Watchpoints and breakpoints share one list, distinguished by the `watch` marker.

## 5. Relationship with simulation controls

- Execution control belongs to GDB: **Continue** is `-exec-continue` (the stub resumes the vCPU), not QMP `cont`.
- Single-stepping is driven by the debug panel's **Step In** / **Step Over** buttons (`dbg:*` IPC); these buttons are unavailable while no
  debugger is attached. The lower-level `sim:step` channel likewise requires the debugger to be attached (otherwise it reports `[BB-105]`,
  PRD §F-SIM-1).
- Do not use the UI speed control/pause and DAP debugging on the same VM at the same time (the stop-and-go state will tear; see
  the [DAP adapter guide](../dap.md)).

## Next steps

- Debug the same simulation with VS Code: [06 · VS Code Debugging (DAP)](06-vscode-dap.md).
- Contract details: [PRD §F-DBG](../PRD.md) and [architecture.md §4](../architecture.md).
