// PRD: §6.6 — Secure preload bridge. Exposes a typed API to the renderer.
// All IPC parameters/returns are JSON-serializable (PRD §6.6).
import { contextBridge, ipcRenderer } from 'electron';
import type { ChipKind, LayoutFile, Netlist } from '@breadesp/netlist';
import type { ProjectData } from './project/ProjectManager.js';
import type { ExternalScanResult } from './project/ExternalProject.js';
import type { ExampleFirmware } from './project/examples.js';
import type { PeripheralCatalogLoadResult, PeripheralCatalogScan } from './peripherals/PluginCatalog.js';

/** DBus forward channel — mirrors QemuDbusChannel in sim-core (PRD §6.7). */
export interface SimDbusChannel {
  socket?: string;
  host?: string;
  port?: number;
}

/** Payload of `sim:load` — mirrors the handler in ipc/handlers.ts (PRD §6.6). */
export interface SimLoadInput {
  elfPath: string;
  chip: ChipKind;
  /**
   * Optional since P6.1: omit to let the Bridge resolve the QEMU binary
   * (packaged bundle / BREADESP_QEMU_BIN / repo bin metadata) and auto-attach
   * the DBus forward channel when the binary carries the breadesp-dbus device.
   */
  qemuBin?: string;
  gdbPort?: number;
  dbus?: SimDbusChannel;
}

const api = {
  // sim:*
  sim: {
    load: (p: SimLoadInput) => ipcRenderer.invoke('sim:load', p),
    start: () => ipcRenderer.invoke('sim:start'),
    pause: () => ipcRenderer.invoke('sim:pause'),
    step: () => ipcRenderer.invoke('sim:step'),
    reset: () => ipcRenderer.invoke('sim:reset'),
    status: () => ipcRenderer.invoke('sim:status'),
    // Speed multiplier (PRD §F-SIM-2, dev-plan task P2.6).
    setSpeed: (p: { factor: number }) => ipcRenderer.invoke('sim:setSpeed', p),
    getSpeed: () => ipcRenderer.invoke('sim:getSpeed'),
    // UART0 input injection (PRD §F-SER-2, dev-plan task P1.10).
    sendUart: (p: { data: string }) => ipcRenderer.invoke('sim:sendUart', p),
    onStatus: (cb: (s: unknown) => void) => {
      const h = (_e: unknown, s: unknown) => cb(s);
      ipcRenderer.on('sim:status', h);
      return () => ipcRenderer.removeListener('sim:status', h);
    },
    onSpeed: (cb: (f: number) => void) => {
      const h = (_e: unknown, f: number) => cb(f);
      ipcRenderer.on('sim:speed', h);
      return () => ipcRenderer.removeListener('sim:speed', h);
    },
    onUart: (cb: (s: string) => void) => {
      const h = (_e: unknown, s: string) => cb(s);
      ipcRenderer.on('sim:uart', h);
      return () => ipcRenderer.removeListener('sim:uart', h);
    },
    onError: (cb: (msg: string) => void) => {
      const h = (_e: unknown, msg: string) => cb(msg);
      ipcRenderer.on('sim:error', h);
      return () => ipcRenderer.removeListener('sim:error', h);
    },
  },
  // fw:*
  fw: {
    load: (p: unknown) => ipcRenderer.invoke('fw:load', p),
    listSymbols: () => ipcRenderer.invoke('fw:listSymbols'),
  },
  // dbg:*
  dbg: {
    connect: () => ipcRenderer.invoke('dbg:connect'),
    disconnect: () => ipcRenderer.invoke('dbg:disconnect'),
    status: () => ipcRenderer.invoke('dbg:status'),
    setBreakpoint: (p: unknown) => ipcRenderer.invoke('dbg:setBreakpoint', p),
    // P4.4 (PRD §F-DBG-4): conditional breakpoints and hardware watchpoints.
    setConditionalBreakpoint: (p: unknown) => ipcRenderer.invoke('dbg:setConditionalBreakpoint', p),
    setWatchpoint: (p: unknown) => ipcRenderer.invoke('dbg:setWatchpoint', p),
    conditionBreakpoint: (p: unknown) => ipcRenderer.invoke('dbg:conditionBreakpoint', p),
    removeBreakpoint: (p: unknown) => ipcRenderer.invoke('dbg:removeBreakpoint', p),
    clearBreakpoints: () => ipcRenderer.invoke('dbg:clearBreakpoints'),
    listBreakpoints: () => ipcRenderer.invoke('dbg:listBreakpoints'),
    continue: () => ipcRenderer.invoke('dbg:continue'),
    step: () => ipcRenderer.invoke('dbg:step'),
    stepOver: () => ipcRenderer.invoke('dbg:stepOver'),
    vars: () => ipcRenderer.invoke('dbg:vars'),
    regs: () => ipcRenderer.invoke('dbg:regs'),
    evaluate: (p: { expr: string }) => ipcRenderer.invoke('dbg:evaluate', p),
    onStopped: (cb: (info: unknown) => void) => {
      const h = (_e: unknown, info: unknown) => cb(info);
      ipcRenderer.on('dbg:stopped', h);
      return () => ipcRenderer.removeListener('dbg:stopped', h);
    },
    onRunning: (cb: () => void) => {
      const h = () => cb();
      ipcRenderer.on('dbg:running', h);
      return () => ipcRenderer.removeListener('dbg:running', h);
    },
    onExit: (cb: (code: number) => void) => {
      const h = (_e: unknown, code: number) => cb(code);
      ipcRenderer.on('dbg:exit', h);
      return () => ipcRenderer.removeListener('dbg:exit', h);
    },
  },
  // proj:*
  proj: {
    // P4.2 (PRD §F-PROJ-2): optional chip/template picks from the new-project
    // wizard; returns the freshly created, Bridge-validated ProjectData.
    // IPC boundary: invoke is untyped over the wire; the main side validates
    // the project before returning it, so this is safe.
    new: (p: { dir: string; chip?: ChipKind; template?: string }) =>
      ipcRenderer.invoke('proj:new', p) as Promise<ProjectData>,
    // IPC boundary: invoke is untyped over the wire; the main side validates
    // the whole project before returning it (openProject), so this is safe.
    open: (p: { dir: string }) => ipcRenderer.invoke('proj:open', p) as Promise<ProjectData>,
    save: (p: { netlist: Netlist; layout: LayoutFile }) => ipcRenderer.invoke('proj:save', p),
    saveAs: (p: { dir: string; netlist: Netlist; layout: LayoutFile }) => ipcRenderer.invoke('proj:saveAs', p),
    close: () => ipcRenderer.invoke('proj:close'),
    // P4.3 (PRD §F-PROJ-3): external PlatformIO/ESP-IDF association. Returns
    // are plain JSON data produced by ProjectManager (paths/mtimes/sizes).
    // IPC boundary: invoke is untyped over the wire; the main side validates
    // and constructs these shapes, so the casts are safe.
    linkExternal: (p: { dir: string }) => ipcRenderer.invoke('proj:linkExternal', p) as Promise<ExternalScanResult>,
    unlinkExternal: () => ipcRenderer.invoke('proj:unlinkExternal') as Promise<void>,
    scanExternal: () => ipcRenderer.invoke('proj:scanExternal') as Promise<ExternalScanResult>,
    importExternal: (p?: { elfPath?: string }) => ipcRenderer.invoke('proj:importExternal', p) as Promise<string>,
    // P6.1 (PRD §F-PROJ-1): bundled examples + native file picker imports.
    listExamples: () => ipcRenderer.invoke('proj:listExamples') as Promise<ExampleFirmware[]>,
    // Onboarding P0: create + open a ready-to-run demo project. The main side
    // picks the directory and validates everything, so the returned
    // ProjectData is safe to hydrate (same boundary note as `new`/`open`).
    createDemo: (p?: { demoId?: string }) => ipcRenderer.invoke('proj:createDemo', p) as Promise<ProjectData>,
    importFirmware: (p: { elfPath: string }) => ipcRenderer.invoke('proj:importFirmware', p) as Promise<string>,
    importFirmwareFile: () => ipcRenderer.invoke('proj:importFirmwareFile') as Promise<string | null>,
  },
  // bb:*
  bb: {
    applyNetlist: (p: unknown) => ipcRenderer.invoke('bb:applyNetlist', p),
    getNetlist: () => ipcRenderer.invoke('bb:getNetlist'),
  },
  // per:* (Bridge -> UI one-way snapshot stream)
  per: {
    onSnapshot: (cb: (s: unknown) => void) => {
      const h = (_e: unknown, s: unknown) => cb(s);
      ipcRenderer.on('per:snapshot', h);
      return () => ipcRenderer.removeListener('per:snapshot', h);
    },
    driveInput: (p: unknown) => ipcRenderer.invoke('per:driveInput', p),
    // Rotary knob gesture (P3.4, PRD §F-BB-3): signed detent steps.
    rotateKnob: (p: { instanceId: string; delta: number }) => ipcRenderer.invoke('per:rotateKnob', p),
    // Local mic capture (P3.2, PRD §F-PER-7): renderer -> Bridge PCM chunks.
    captureChunk: (p: { instanceId: string; rate: number; samples: number[] }) =>
      ipcRenderer.invoke('per:captureChunk', p),
    // Local peripheral catalog (P5.2, PRD §F-EXT-3). Returns are plain JSON
    // data produced by PluginCatalog (paths/manifests/metadata). IPC boundary:
    // invoke is untyped over the wire; the main side constructs these shapes.
    catalogScan: () => ipcRenderer.invoke('per:catalogScan') as Promise<PeripheralCatalogScan>,
    catalogLoad: (p: { dir: string }) => ipcRenderer.invoke('per:catalogLoad', p) as Promise<PeripheralCatalogLoadResult>,
  },
};

contextBridge.exposeInMainWorld('breadesp', api);

export type BreadespApi = typeof api;
