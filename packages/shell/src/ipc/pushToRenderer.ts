// PRD: §6.6, §4.7 — Bridge -> UI push guard.
//
// Every Bridge -> UI push in handlers.ts forwards through the renderer's
// webContents. `deps.win?.webContents.send(...)` only guards null/undefined:
// once the window is destroyed the reference still exists, and reading
// `webContents` off it throws `TypeError: Object has been destroyed`.
//
// The pushes are driven by sources that outlive the window — PeripheralManager's
// 30fps trailing-flush timer, QemuRunner status/uart/error events, GdbBridge
// events — so closing the window while a simulation runs makes that throw fire
// from a timer callback. In the main process that becomes an *uncaught*
// exception, which Electron surfaces as a blocking error dialog; one dialog per
// in-flight snapshot means the user cannot get out of it.
//
// This module is the single place that answers "is there still a renderer to
// push to?". It stays free of React/DOM/electron imports and takes a structural
// window type so it is testable in this package's node-environment suite.

/**
 * The slice of `BrowserWindow` this guard needs. Structural on purpose: tests
 * pass plain objects, and the real `BrowserWindow` satisfies it.
 */
export interface PushTarget {
  isDestroyed(): boolean;
  readonly webContents: {
    isDestroyed(): boolean;
    send(channel: string, ...args: unknown[]): void;
  };
}

/**
 * Push one IPC message to the renderer when it can still receive it.
 *
 * Returns `true` when the message was handed to webContents, `false` when it
 * was dropped because the window (or its webContents) is gone. Dropping is the
 * correct outcome during teardown: the renderer is already unloaded, so there
 * is nobody left to inform.
 *
 * Order matters. `webContents` must not be read before `isDestroyed()` — that
 * getter is exactly what throws on a destroyed window. A destroyed webContents
 * under a live window (renderer crashed/reloaded) is checked separately.
 */
export function pushToRenderer(win: PushTarget | undefined, channel: string, ...args: unknown[]): boolean {
  if (win === undefined) return false;
  if (win.isDestroyed()) return false;
  const wc = win.webContents;
  if (wc.isDestroyed()) return false;
  wc.send(channel, ...args);
  return true;
}
