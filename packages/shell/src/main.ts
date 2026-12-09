// PRD: §4, §10 — Electron main entry. Hosts the Bridge and wires IPC handlers.
// AI Agent: keep IPC channel naming prefixes per PRD §6.6 (sim:/fw:/dbg:/proj:/bb:/per:).
import { app, BrowserWindow } from 'electron';
import { join } from 'node:path';
import { registerIpcHandlers } from './ipc/handlers.js';
import { ProjectManager } from './project/ProjectManager.js';
import { QemuRunner } from './qemu/QemuRunner.js';
import { DBusChannel } from './qemu/DBusChannel.js';
import { GdbBridge } from './debugger/GdbBridge.js';
import { PeripheralManager } from './peripherals/PeripheralManager.js';
import { PluginCatalog } from './peripherals/PluginCatalog.js';
import { registerBuiltins } from '@breadesp/peripherals';

/** Upper bound for teardown before the quit is forced through anyway. */
const TEARDOWN_TIMEOUT_MS = 3000;

async function bootstrap() {
  // Singletons shared across IPC handlers.
  registerBuiltins();
  const project = new ProjectManager();
  const qemu = new QemuRunner();
  const gdb = new GdbBridge();
  const peripherals = new PeripheralManager();
  // Local peripheral catalog (P5.2, PRD §F-EXT-3): the offline marketplace.
  const catalog = new PluginCatalog();

  // P6.1 (PRD §4.2): the production DBus forward channel. The breadesp-dbus
  // device connects out to this loopback listener during realize; firmware bus
  // transactions flow into the peripheral models, and model injections
  // (button/knob/mic/SHT30) flow back. Listening happens once at boot —
  // QemuRunner reuses the same channel across stop/load cycles.
  const dbus = new DBusChannel();
  dbus.onTransaction((tx) => peripherals.route(tx));
  peripherals.on('inject', (inj) => { dbus.sendInject(inj); });
  await dbus.listen({ port: 0 });

  await app.whenReady();
  const win = new BrowserWindow({
    width: 1280, height: 800,
    webPreferences: {
      preload: join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Handlers must be registered before the renderer starts invoking, and the
  // window must exist before them: every Bridge -> UI push (sim:status/uart,
  // per:snapshot, dbg:*) forwards through deps.win.webContents.send — without
  // it the pushes are silently dropped and the UI never hears the sim.
  await registerIpcHandlers({
    project, qemu, gdb, peripherals, catalog, dbus, win,
    // Onboarding P0: demos land in a visible, user-editable place rather than
    // a temp dir the user can never find. ProjectManager mkdir -p's it.
    demosRoot: () => join(app.getPath('documents'), 'BreadESP', 'demos'),
  });

  // Dev: load Vite dev server; Prod: load built index.html.
  if (process.env.VITE_DEV_SERVER_URL) {
    await win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    await win.loadFile(join(__dirname, '../../ui/dist/index.html'));
  }

  // PRD §4.7 — teardown. Nothing here used to run on quit: QEMU and GDB child
  // processes, the DBus listener and PeripheralManager's 30fps trailing-flush
  // timers all outlived the window. Closing the app mid-simulation therefore
  // left an orphan QEMU holding the firmware, and kept pushing snapshots at a
  // destroyed renderer — an uncaught main-process exception per in-flight
  // snapshot, i.e. a stream of blocking error dialogs the user could not
  // dismiss. pushToRenderer now drops those pushes; this stops producing them.
  //
  // Idempotent: `before-quit` can fire more than once (a second quit request
  // while the first teardown is still awaiting), and `window-all-closed`
  // overlaps with it. The first call owns the work; later calls await it.
  let teardown: Promise<void> | undefined;
  const shutdown = (): Promise<void> => {
    teardown ??= (async () => {
      // Stop the producers first so nothing new is emitted while we tear down.
      await Promise.allSettled([qemu.stop(), gdb.stop()]);
      // Cancels armed trailing-flush timers and disposes every model (the mic's
      // capture interval included).
      peripherals.dispose();
      await dbus.close().catch(() => {});
    })();
    return teardown;
  };

  // Closing the last window quits on Windows/Linux; without this the app would
  // linger in the background with QEMU still running.
  app.on('window-all-closed', () => { app.quit(); });

  app.on('before-quit', (event) => {
    if (teardown !== undefined) return; // already tearing down: let this quit through
    // Hold the quit until teardown finishes, then re-issue it. Bounded so a
    // wedged QEMU/GDB can never make the app unquittable — that is the very
    // failure this fix exists to remove.
    event.preventDefault();
    const guard = new Promise<void>((resolve) => { setTimeout(resolve, TEARDOWN_TIMEOUT_MS); });
    void Promise.race([shutdown(), guard]).then(() => { app.quit(); });
  });
}

bootstrap().catch((err) => { console.error(err); process.exit(1); });
