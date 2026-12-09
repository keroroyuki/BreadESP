// PRD: §6.6, §4.7 — Bridge -> UI push guard.
//
// Regression cover for the shutdown crash: `deps.win?.webContents.send(...)`
// only guarded null/undefined, so a push that arrived after the window was
// destroyed threw `TypeError: Object has been destroyed` from a timer callback
// (PeripheralManager's 30fps trailing flush). In the main process that is an
// uncaught exception, which Electron shows as a blocking error dialog — one per
// in-flight snapshot, undismissable while the app tries to quit.
import { describe, expect, it, vi } from 'vitest';

import { pushToRenderer, type PushTarget } from '../src/ipc/pushToRenderer.js';

/** A live window: both the window and its webContents are usable. */
function liveWindow() {
  const send = vi.fn();
  const win = {
    isDestroyed: () => false,
    webContents: { isDestroyed: () => false, send },
  };
  return { win: win as unknown as PushTarget, send };
}

/**
 * A destroyed window, modelled on Electron's actual behaviour: `isDestroyed()`
 * answers truthfully, but reading `webContents` throws. This getter is the whole
 * point — a guard that reads `webContents` before checking `isDestroyed()` still
 * crashes, so the test would catch a reordering regression.
 */
function destroyedWindow() {
  const win = {
    isDestroyed: () => true,
    get webContents(): never {
      throw new TypeError('Object has been destroyed');
    },
  };
  return win as unknown as PushTarget;
}

describe('pushToRenderer', () => {
  it('sends through webContents on a live window', () => {
    const { win, send } = liveWindow();
    expect(pushToRenderer(win, 'per:snapshot', { instanceId: 'led-1' })).toBe(true);
    expect(send).toHaveBeenCalledWith('per:snapshot', { instanceId: 'led-1' });
  });

  it('forwards multiple payload arguments untouched', () => {
    const { win, send } = liveWindow();
    pushToRenderer(win, 'sim:error', 'boom');
    expect(send).toHaveBeenCalledWith('sim:error', 'boom');
  });

  it('drops the push when there is no window at all', () => {
    expect(pushToRenderer(undefined, 'sim:status', 'running')).toBe(false);
  });

  it('drops the push on a destroyed window without reading webContents', () => {
    // Would throw `Object has been destroyed` if the guard touched webContents
    // first; reaching this assertion means isDestroyed() short-circuited.
    expect(() => pushToRenderer(destroyedWindow(), 'per:snapshot', {})).not.toThrow();
    expect(pushToRenderer(destroyedWindow(), 'per:snapshot', {})).toBe(false);
  });

  it('drops the push when webContents is destroyed under a live window', () => {
    // Renderer crashed or reloaded: the window object survives, the target does not.
    const send = vi.fn();
    const win = {
      isDestroyed: () => false,
      webContents: { isDestroyed: () => true, send },
    } as unknown as PushTarget;
    expect(pushToRenderer(win, 'sim:uart', 'text')).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('drops every channel a teardown can still emit', () => {
    const dead = destroyedWindow();
    // The exact channel set handlers.ts pushes; none may throw during shutdown.
    for (const channel of [
      'per:snapshot', 'sim:status', 'sim:speed', 'sim:uart',
      'sim:error', 'dbg:stopped', 'dbg:running', 'dbg:exit',
    ]) {
      expect(pushToRenderer(dead, channel, 'payload')).toBe(false);
    }
  });
});
