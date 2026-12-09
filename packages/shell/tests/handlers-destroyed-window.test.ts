// PRD: §6.6, §4.7 — handler-level regression cover for the shutdown crash.
//
// The reported failure: closing BreadESP while a simulation runs pops up
// "A JavaScript error occurred in the main process — TypeError: Object has been
// destroyed at PeripheralManager.<anonymous> ... at PeripheralManager.flushSlot
// at Timeout._onTimeout". PeripheralManager's 30fps trailing-flush timer fires
// after the window is destroyed, handlers.ts pushed through
// `deps.win?.webContents.send(...)`, and `?.` does not protect against a
// destroyed window — reading `webContents` off it throws.
//
// These tests drive the real emitter path (emit -> registered listener), so they
// fail against the old `deps.win?.webContents.send` form and pass with
// pushToRenderer.
import { describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';

const state = vi.hoisted(() => ({
  handles: new Map<string, (e: unknown, ...args: unknown[]) => unknown>(),
  openDialog: vi.fn(),
}));

vi.mock('electron', () => ({
  ipcMain: {
    handle: (channel: string, handler: (e: unknown, ...args: unknown[]) => unknown) => {
      state.handles.set(channel, handler);
    },
  },
  dialog: { showOpenDialog: (...args: unknown[]) => state.openDialog(...args) },
}));

import { registerIpcHandlers, type HandlerDeps } from '../src/ipc/handlers.js';

/** A live window that records what reached the renderer. */
function liveWindow() {
  const send = vi.fn();
  return {
    send,
    win: {
      isDestroyed: () => false,
      webContents: { isDestroyed: () => false, send },
    },
  };
}

/** Electron's real destroyed-window behaviour: reading webContents throws. */
function destroyedWindow() {
  return {
    isDestroyed: () => true,
    get webContents(): never {
      throw new TypeError('Object has been destroyed');
    },
  };
}

/** Real emitters so the test exercises the actual `on(...)` listener wiring. */
function stubDeps(win: unknown): HandlerDeps {
  const peripherals = new EventEmitter();
  const qemu = new EventEmitter();
  const gdb = new EventEmitter();
  return {
    project: {},
    qemu,
    gdb,
    peripherals,
    catalog: {},
    win,
  } as unknown as HandlerDeps;
}

describe('IPC pushes after the window is destroyed', () => {
  it('a snapshot emitted during teardown does not throw', async () => {
    const deps = stubDeps(destroyedWindow());
    await registerIpcHandlers(deps);

    // Exactly what PeripheralManager.flushSlot does on the trailing edge.
    expect(() => deps.peripherals.emit('snapshot', { instanceId: 'led-1', type: 'led' })).not.toThrow();
  });

  it('QEMU status/uart/speed/error emitted during teardown do not throw', async () => {
    const deps = stubDeps(destroyedWindow());
    await registerIpcHandlers(deps);

    expect(() => deps.qemu.emit('status', 'running')).not.toThrow();
    expect(() => deps.qemu.emit('speed', 1)).not.toThrow();
    expect(() => deps.qemu.emit('uart', 'hello')).not.toThrow();
    expect(() => deps.qemu.emit('error', new Error('boom'))).not.toThrow();
  });

  it('debugger pushes emitted during teardown do not throw', async () => {
    const deps = stubDeps(destroyedWindow());
    await registerIpcHandlers(deps);

    expect(() => deps.gdb.emit('stopped', { reason: 'breakpoint' })).not.toThrow();
    expect(() => deps.gdb.emit('running')).not.toThrow();
    expect(() => deps.gdb.emit('exit', 0)).not.toThrow();
  });

  it('pushes still reach a live renderer unchanged', async () => {
    const { win, send } = liveWindow();
    const deps = stubDeps(win);
    await registerIpcHandlers(deps);

    deps.peripherals.emit('snapshot', { instanceId: 'led-1', type: 'led' });
    deps.qemu.emit('status', 'running');
    deps.qemu.emit('uart', 'hello');
    deps.gdb.emit('exit', 0);

    expect(send).toHaveBeenCalledWith('per:snapshot', { instanceId: 'led-1', type: 'led' });
    expect(send).toHaveBeenCalledWith('sim:status', 'running');
    expect(send).toHaveBeenCalledWith('sim:uart', 'hello');
    expect(send).toHaveBeenCalledWith('dbg:exit', 0);
  });

  it('a window that disappears mid-session stops receiving without throwing', async () => {
    // The realistic sequence: live, then destroyed, then the trailing flush lands.
    const send = vi.fn();
    let destroyed = false;
    const win = {
      isDestroyed: () => destroyed,
      get webContents() {
        if (destroyed) throw new TypeError('Object has been destroyed');
        return { isDestroyed: () => false, send };
      },
    };
    const deps = stubDeps(win);
    await registerIpcHandlers(deps);

    deps.peripherals.emit('snapshot', { instanceId: 'led-1', type: 'led' });
    expect(send).toHaveBeenCalledTimes(1);

    destroyed = true;
    expect(() => deps.peripherals.emit('snapshot', { instanceId: 'led-1', type: 'led' })).not.toThrow();
    expect(send).toHaveBeenCalledTimes(1); // dropped, not delivered twice
  });

  it('proj:importFirmwareFile falls back to an unparented dialog when the window is gone', async () => {
    const deps = stubDeps(destroyedWindow());
    state.openDialog.mockResolvedValue({ canceled: true, filePaths: [] });
    await registerIpcHandlers(deps);

    await expect(state.handles.get('proj:importFirmwareFile')!(undefined)).resolves.toBeNull();
    // A destroyed window must not be handed to showOpenDialog (it throws there too).
    expect(state.openDialog).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Import firmware ELF' }),
    );
  });
});
