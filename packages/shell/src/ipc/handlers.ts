// PRD: §6.6 — IPC handler registration. Bridges renderer calls to Bridge services.
import { ipcMain, dialog, type BrowserWindow } from 'electron';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { chipKindSchema } from '@breadesp/netlist';
import type { ChipKind, LayoutFile, Netlist } from '@breadesp/netlist';
import type { ProjectManager } from '../project/ProjectManager.js';
import type { QemuRunner, QemuLoadInput } from '../qemu/QemuRunner.js';
import type { GdbBridge } from '../debugger/GdbBridge.js';
import type { PeripheralManager } from '../peripherals/PeripheralManager.js';
import type { PluginCatalog } from '../peripherals/PluginCatalog.js';
import type { DBusChannel } from '../qemu/DBusChannel.js';
import { resolveQemu } from '../qemu/resolveQemu.js';
import { pushToRenderer } from './pushToRenderer.js';
import { listExampleFirmware } from '../project/examples.js';
import { DEFAULT_DEMO_ID, DEMO_DIR_ATTEMPTS, demoDirName, findDemo } from '../project/demo.js';

export interface HandlerDeps {
  project: ProjectManager;
  qemu: QemuRunner;
  gdb: GdbBridge;
  peripherals: PeripheralManager;
  catalog: PluginCatalog;
  /**
   * Live DBus forward channel (P6.1, PRD §4.2/§6.7): when the resolved QEMU
   * carries the breadesp-dbus device, loads pass its coordinates so bus
   * transactions reach the peripheral models. Absent in unit tests.
   */
  dbus?: DBusChannel;
  win?: BrowserWindow;
  /**
   * Onboarding P0: parent directory for one-click demo projects. Injected
   * rather than read from `app.getPath` here so this module keeps importing
   * only ipcMain/dialog from electron (main.ts owns the app lifecycle).
   * Absent in unit tests — `proj:createDemo` then fails with [BB-133].
   */
  demosRoot?: () => string;
}

export async function registerIpcHandlers(deps: HandlerDeps): Promise<void> {
  const { project, qemu, gdb, peripherals, catalog } = deps;

  /**
   * P6.1: a renderer-supplied qemuBin keeps full manual control (its dbus
   * field included); an omitted qemuBin resolves the binary (packaged bundle /
   * env override / repo metadata) and auto-attaches the live DBus channel when
   * that binary carries the breadesp-dbus device.
   */
  function qemuLoadArgs(p: { elfPath: string; chip: ChipKind; qemuBin?: string; gdbPort?: number; dbus?: QemuLoadInput['dbus'] }): QemuLoadInput {
    const base = { firmwareElf: p.elfPath, chip: p.chip, gdbPort: p.gdbPort };
    if (typeof p.qemuBin === 'string' && p.qemuBin !== '') {
      return { ...base, qemuBin: p.qemuBin, dbus: p.dbus };
    }
    const resolved = resolveQemu(p.chip);
    return {
      ...base,
      qemuBin: resolved.qemuBin,
      dbus: resolved.hasDevice && deps.dbus !== undefined ? { host: '127.0.0.1', port: deps.dbus.port } : undefined,
    };
  }

  // sim:*
  ipcMain.handle('sim:load', async (_e, p: { elfPath: string; chip: ChipKind; qemuBin?: string; gdbPort?: number; dbus?: { socket?: string; host?: string; port?: number } }) => {
    // Architecture gate before spawn (dev-plan task P0.6, PRD §9).
    await project.validateFirmware(p.elfPath, p.chip);
    return qemu.load(qemuLoadArgs(p));
  });
  ipcMain.handle('sim:start', async () => qemu.start());
  ipcMain.handle('sim:pause', async () => qemu.pause());
  // Instruction-level stepping is a GDB stub capability (PRD §F-SIM-1 +
  // §F-DBG-2): route through the bridge, which the debug panel attaches
  // lazily via dbg:connect (dev-plan task P1.9).
  ipcMain.handle('sim:step', async () => {
    if (!gdb.isConnected()) {
      throw new Error('[BB-105] single-step requires the debugger attached; call dbg:connect first');
    }
    return gdb.step();
  });
  ipcMain.handle('sim:reset', async () => qemu.reset());
  ipcMain.handle('sim:status', async () => qemu.getStatus());
  // Simulation speed multiplier (PRD §F-SIM-2, dev-plan task P2.6): the runner
  // validates the [0.1, 10] range and throttles the logical clock by QMP
  // duty-cycling; out-of-range factors reject with [BB-116].
  ipcMain.handle('sim:setSpeed', async (_e, p: { factor: number }) => qemu.setSpeed(p.factor));
  ipcMain.handle('sim:getSpeed', async () => qemu.getSpeed());
  // UART0 input injection (PRD §F-SER-2, dev-plan task P1.10): bytes written to
  // the QEMU stdin pipe land in the guest UART RX FIFO. Unloaded VMs reject
  // with [BB-102] straight from QemuRunner.writeStdin.
  ipcMain.handle('sim:sendUart', async (_e, p: { data: string }) => qemu.writeStdin(p.data));

  // fw:*
  ipcMain.handle('fw:load', async (_e, p: { elfPath: string; chip: ChipKind; qemuBin?: string }) => {
    // Architecture gate before spawn (dev-plan task P0.6, PRD §9).
    await project.validateFirmware(p.elfPath, p.chip);
    return qemu.load(qemuLoadArgs(p));
  });
  ipcMain.handle('fw:listSymbols', async () => { /* TODO(PRD §F-FW-4): via gdb info functions */ return []; });

  // dbg:* (dev-plan task P1.9 — debug panel surface, PRD §F-DBG-1..5)
  // Connection is lazy: QemuRunner.load() always arms the GDB stub, the panel
  // attaches at any time via dbg:connect with the port/ELF it remembers.
  ipcMain.handle('dbg:connect', async () => {
    if (gdb.isConnected()) return { connected: true }; // idempotent attach
    const gdbPort = qemu.getGdbPort();
    const firmwareElf = qemu.getFirmwareElf();
    if (gdbPort === null || firmwareElf === null) {
      throw new Error('[BB-115] no firmware loaded; call sim:load before attaching the debugger');
    }
    const gdbBin = process.env.BREADESP_GDB_BIN;
    if (gdbBin === undefined) {
      throw new Error('[BB-110] BREADESP_GDB_BIN is not set; cannot spawn xtensa-esp32-elf-gdb');
    }
    // Chip drives the esp-gdb Xtensa dynconfig selection (P4.5): without it
    // esp-gdb's built-in register layout mismatches the QEMU stub ('g' packet error).
    await gdb.start({
      gdbBin,
      elfPath: firmwareElf,
      targetHost: '127.0.0.1',
      port: gdbPort,
      chip: qemu.getChip() ?? undefined,
    });
    return { connected: true };
  });
  ipcMain.handle('dbg:disconnect', async () => gdb.stop());
  ipcMain.handle('dbg:status', async () => ({ connected: gdb.isConnected() }));
  ipcMain.handle('dbg:setBreakpoint', async (_e, p: { at: string }) => gdb.setBreakpoint(p.at));
  // P4.4 (PRD §F-DBG-4): conditional breakpoints and watchpoints. Payloads are
  // renderer-controlled, so validate at this boundary; deeper failures come
  // back from GDB as [BB-113].
  ipcMain.handle('dbg:setConditionalBreakpoint', async (_e, p: { at: string; condition: string }) => {
    if (typeof p?.at !== 'string' || p.at.length === 0 || typeof p?.condition !== 'string' || p.condition.length === 0) {
      throw new Error('[BB-131] invalid dbg:setConditionalBreakpoint payload (at/condition)');
    }
    return gdb.setConditionalBreakpoint(p.at, p.condition);
  });
  ipcMain.handle('dbg:setWatchpoint', async (_e, p: { expr: string; mode?: 'write' | 'read' | 'access' }) => {
    if (
      typeof p?.expr !== 'string' || p.expr.length === 0 ||
      (p?.mode !== undefined && p.mode !== 'write' && p.mode !== 'read' && p.mode !== 'access')
    ) {
      throw new Error('[BB-131] invalid dbg:setWatchpoint payload (expr/mode)');
    }
    return gdb.setWatchpoint(p.expr, p.mode ?? 'write');
  });
  ipcMain.handle('dbg:conditionBreakpoint', async (_e, p: { id: number; condition: string }) => {
    if (!Number.isFinite(p?.id) || typeof p?.condition !== 'string') {
      throw new Error('[BB-131] invalid dbg:conditionBreakpoint payload (id/condition)');
    }
    return gdb.conditionBreakpoint(p.id, p.condition);
  });
  ipcMain.handle('dbg:removeBreakpoint', async (_e, p: { id: number }) => gdb.removeBreakpoint(p.id));
  ipcMain.handle('dbg:clearBreakpoints', async () => gdb.clearBreakpoints());
  ipcMain.handle('dbg:listBreakpoints', async () => gdb.listBreakpoints());
  ipcMain.handle('dbg:continue', async () => gdb.continue());
  ipcMain.handle('dbg:step', async () => gdb.step());
  ipcMain.handle('dbg:stepOver', async () => gdb.stepOver());
  ipcMain.handle('dbg:vars', async () => gdb.vars());
  ipcMain.handle('dbg:regs', async () => gdb.regs());
  ipcMain.handle('dbg:evaluate', async (_e, p: { expr: string }) => gdb.evaluate(p.expr));

  // proj:*
  // P4.2 (PRD §F-PROJ-2): new takes the wizard's chip/template picks; the
  // payload is renderer-controlled, so validate at this boundary. Unknown
  // templates/chips are rejected deeper by ProjectManager with [BB-125].
  ipcMain.handle('proj:new', async (_e, p: { dir: string; chip?: ChipKind; template?: string }) => {
    if (
      typeof p?.dir !== 'string' || p.dir.length === 0 ||
      (p.chip !== undefined && !chipKindSchema.safeParse(p.chip).success) ||
      (p.template !== undefined && (typeof p.template !== 'string' || p.template.length === 0))
    ) {
      throw new Error('[BB-126] invalid proj:new payload (dir/chip/template)');
    }
    return project.newProject(p.dir, { chip: p.chip, template: p.template });
  });
  ipcMain.handle('proj:open', async (_e, p: { dir: string }) => project.openProject(p.dir));
  // IPC boundary: payloads arrive as plain JSON data; saveProject re-validates
  // both halves before anything is written (PRD §6.6).
  ipcMain.handle('proj:save', async (_e, p: { netlist: Netlist; layout: LayoutFile }) =>
    project.saveProject(p.netlist, p.layout));
  ipcMain.handle('proj:saveAs', async (_e, p: { dir: string; netlist: Netlist; layout: LayoutFile }) => {
    await project.newProject(p.dir);
    await project.saveProject(p.netlist, p.layout);
  });
  ipcMain.handle('proj:close', async () => project.close());
  // P4.3 (PRD §F-PROJ-3): external PlatformIO/ESP-IDF project association.
  // Payloads are renderer-controlled, so validate at this boundary; deeper
  // failures are coded [BB-127..129] by ProjectManager.
  ipcMain.handle('proj:linkExternal', async (_e, p: { dir: string }) => {
    if (typeof p?.dir !== 'string' || p.dir.length === 0) {
      throw new Error('[BB-130] invalid proj:linkExternal payload (dir)');
    }
    return project.linkExternalProject(p.dir);
  });
  ipcMain.handle('proj:unlinkExternal', async () => project.unlinkExternalProject());
  ipcMain.handle('proj:scanExternal', async () => project.scanExternalFirmware());
  ipcMain.handle('proj:importExternal', async (_e, p?: { elfPath?: string }) => {
    if (
      p !== undefined && p !== null &&
      (typeof p !== 'object' || Array.isArray(p) ||
        (p.elfPath !== undefined && (typeof p.elfPath !== 'string' || p.elfPath.length === 0)))
    ) {
      throw new Error('[BB-130] invalid proj:importExternal payload (elfPath)');
    }
    return project.importExternalFirmware(p?.elfPath);
  });
  // P6.1 (PRD §F-PROJ-1): firmware import. The arbitrary-file path opens a
  // native picker in the main process (renderer file inputs cannot yield an
  // absolute path under contextIsolation); both paths run the [BB-101]
  // architecture gate inside ProjectManager.importFirmware.
  ipcMain.handle('proj:listExamples', async () => listExampleFirmware());
  // Onboarding P0: one-click demo. The renderer sends only a registry id — the
  // directory is chosen here, because under contextIsolation the renderer can
  // neither read app paths nor be trusted to pick a safe one. Everything the
  // first-run user would otherwise have to type (folder, chip, template,
  // firmware) is decided main-side, so the flow needs zero path input.
  ipcMain.handle('proj:createDemo', async (_e, p?: { demoId?: string }) => {
    const demoId = p?.demoId ?? DEFAULT_DEMO_ID;
    if (typeof demoId !== 'string' || demoId.length === 0) {
      throw new Error('[BB-133] invalid proj:createDemo payload (demoId)');
    }
    const demo = findDemo(demoId);
    if (demo === undefined) {
      throw new Error(`[BB-133] unknown demo "${demoId}"`);
    }
    const root = deps.demosRoot?.();
    if (root === undefined || root === '') {
      throw new Error('[BB-133] demo directory is not configured in this build');
    }
    // The bundled firmware is looked up by name AND chip: a renamed or
    // wrong-arch fixture must fail here, not after the project is on disk.
    const firmware = listExampleFirmware().find((f) => f.name === demo.firmware && f.chip === demo.chip);
    if (firmware === undefined) {
      throw new Error(`[BB-134] demo "${demo.id}" needs bundled firmware ${demo.firmware} for ${demo.chip}, which is missing`);
    }
    // ProjectManager refuses to clobber an existing project ([BB-124]), so pick
    // the first free name; two demos started in the same second get -2, -3, …
    const now = Date.now();
    let dir: string | null = null;
    for (let attempt = 0; attempt < DEMO_DIR_ATTEMPTS; attempt++) {
      const candidate = join(root, demoDirName(demo.id, now, attempt));
      if (!existsSync(join(candidate, 'meta.json'))) {
        dir = candidate;
        break;
      }
    }
    if (dir === null) {
      throw new Error(`[BB-134] could not find a free demo directory under ${root}`);
    }
    await project.newProject(dir, { chip: demo.chip, template: demo.template });
    // importFirmware runs the [BB-101] architecture gate against the saved
    // netlist's chip, so a demo can never end up with a mismatched ELF.
    await project.importFirmware(firmware.path);
    // Re-open so the returned ProjectData carries firmwareElf — newProject
    // returned before the ELF existed.
    return project.openProject(dir);
  });
  ipcMain.handle('proj:importFirmware', async (_e, p: { elfPath: string }) => {
    if (typeof p?.elfPath !== 'string' || p.elfPath.length === 0) {
      throw new Error('[BB-130] invalid proj:importFirmware payload (elfPath)');
    }
    return project.importFirmware(p.elfPath);
  });
  ipcMain.handle('proj:importFirmwareFile', async () => {
    const options = {
      title: 'Import firmware ELF',
      filters: [{ name: 'ESP32 firmware', extensions: ['elf'] }],
      properties: ['openFile' as const],
    };
    // A destroyed window cannot parent a dialog: passing one throws the same
    // `Object has been destroyed` the push sites used to hit, so fall back to
    // the unparented form instead of failing the import outright.
    const parent = deps.win !== undefined && !deps.win.isDestroyed() ? deps.win : undefined;
    const result = parent !== undefined
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || result.filePaths.length === 0) return null;
    return project.importFirmware(result.filePaths[0]);
  });

  // bb:*
  ipcMain.handle('bb:applyNetlist', async (_e, p: unknown) => peripherals.applyNetlist(p as never));
  ipcMain.handle('bb:getNetlist', async () => project.loadNetlist());

  // per:*
  // P3.4: the payload is renderer-controlled, so validate at this boundary.
  ipcMain.handle('per:driveInput', async (_e, p: { instanceId: string; pin: string; level: 0 | 1 }) => {
    if (
      typeof p?.instanceId !== 'string' || p.instanceId.length === 0 ||
      typeof p?.pin !== 'string' || p.pin.length === 0 ||
      (p?.level !== 0 && p?.level !== 1)
    ) {
      throw new Error('[BB-203] invalid per:driveInput payload (instanceId/pin/level)');
    }
    peripherals.driveInput(p.instanceId, p.pin, p.level);
  });
  // Rotary knob gesture (P3.4, PRD §F-BB-3): delta is signed detent steps
  // (positive = clockwise); the model plays the quadrature sequence over time.
  ipcMain.handle('per:rotateKnob', async (_e, p: { instanceId: string; delta: number }) => {
    if (
      typeof p?.instanceId !== 'string' || p.instanceId.length === 0 ||
      !Number.isFinite(p?.delta) || Math.abs(p.delta) > 256
    ) {
      throw new Error('[BB-204] invalid per:rotateKnob payload (instanceId/delta)');
    }
    peripherals.driveRotate(p.instanceId, Math.trunc(p.delta));
  });
  // Local mic capture (P3.2, PRD §F-PER-7/§6.6): the renderer pushes host-mic
  // PCM chunks; the model resamples and injects them over the DBus reverse
  // channel. The payload is renderer-controlled, so validate at this boundary.
  ipcMain.handle('per:captureChunk', async (_e, p: { instanceId: string; rate: number; samples: number[] }) => {
    if (
      typeof p?.instanceId !== 'string' || p.instanceId.length === 0 ||
      !Number.isFinite(p?.rate) || p.rate < 1000 || p.rate > 192000 ||
      !Array.isArray(p?.samples) || p.samples.length === 0 || p.samples.length > 192000 ||
      p.samples.some((s) => typeof s !== 'number' || !Number.isFinite(s))
    ) {
      throw new Error('[BB-202] invalid per:captureChunk payload (instanceId/rate/samples)');
    }
    peripherals.feedCapture(p.instanceId, { rate: p.rate, samples: p.samples });
  });

  // Local peripheral catalog (P5.2, PRD §F-EXT-3 "offline marketplace"):
  // scan the local peripherals root (read-only) and load a package into the
  // Bridge registry on explicit user request. The load target must be a
  // currently-scanned 'ok' entry — the catalog re-scans internally, so this
  // channel cannot be talked into importing arbitrary paths ([BB-224]).
  ipcMain.handle('per:catalogScan', async () => catalog.scan());
  ipcMain.handle('per:catalogLoad', async (_e, p: { dir: string }) => {
    if (typeof p?.dir !== 'string' || p.dir.length === 0) {
      throw new Error('[BB-225] invalid per:catalogLoad payload (dir)');
    }
    return catalog.load(p.dir);
  });

  // Forward peripheral snapshots to the renderer (Bridge -> UI, PRD §6.6).
  //
  // Every push goes through pushToRenderer, never `deps.win?.webContents.send`:
  // `?.` only guards null/undefined, and reading `webContents` off a *destroyed*
  // window throws `Object has been destroyed`. These events come from sources
  // that outlive the window (the 30fps trailing-flush timer, QEMU/GDB child
  // processes), so closing the window mid-simulation turned that throw into an
  // uncaught main-process exception — a blocking error dialog, one per in-flight
  // snapshot, which the user could not get out of. Dropping the push once the
  // renderer is gone is correct: there is nobody left to inform.
  peripherals.on('snapshot', (s: unknown) => { pushToRenderer(deps.win, 'per:snapshot', s); });
  qemu.on('status', (s: string) => { pushToRenderer(deps.win, 'sim:status', s); });
  qemu.on('speed', (f: number) => { pushToRenderer(deps.win, 'sim:speed', f); });
  qemu.on('uart', (s: string) => { pushToRenderer(deps.win, 'sim:uart', s); });
  // QemuRunner only emits 'error' when listened for; subscribing here also
  // keeps the message out of the 'log' fallback (dev-plan task P1.1).
  qemu.on('error', (err: Error) => { pushToRenderer(deps.win, 'sim:error', err.message); });
  // Debugger stop/run/exit pushes (dev-plan task P1.9): async stops (breakpoint
  // hits, step ends) update the panel without a renderer poll.
  gdb.on('stopped', (info: unknown) => { pushToRenderer(deps.win, 'dbg:stopped', info); });
  gdb.on('running', () => { pushToRenderer(deps.win, 'dbg:running'); });
  gdb.on('exit', (code: number) => { pushToRenderer(deps.win, 'dbg:exit', code); });
}
