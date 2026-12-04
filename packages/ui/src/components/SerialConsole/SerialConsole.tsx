// PRD: §F-SER-1, §F-SER-2 — UART0 console: output stream + line input injection.
// T5.1: user-facing strings go through the i18n dictionary.
import { useEffect, useRef, useState } from 'react';
import { bridge } from '../../ipc/bridge';
import { useSimulationStore } from '../../store/simulationStore';
import { useT } from '../../i18n';
import { Icon } from '../ui/Icon';

// uart-echo.elf caps a line at 127 bytes; stay under it so nothing is dropped.
const INPUT_MAX = 120;

/** Statuses under which a QEMU process exists and accepts stdin bytes. */
function sendable(status: string): boolean {
  return status === 'loaded' || status === 'running' || status === 'paused';
}

export function SerialConsole() {
  const uart = useSimulationStore((s) => s.uart);
  const status = useSimulationStore((s) => s.status);
  const clearUart = useSimulationStore((s) => s.clearUart);
  const [input, setInput] = useState('');
  const outputRef = useRef<HTMLDivElement | null>(null);
  const t = useT();

  useEffect(() => {
    // sim:uart push channel (Bridge -> UI via preload, PRD §6.6).
    const unsubUart = bridge.sim.onUart((s) => useSimulationStore.getState().appendUart(s));
    return unsubUart;
  }, []);

  // Follow new firmware output unless the user deliberately scrolls away.
  useEffect(() => {
    const output = outputRef.current;
    if (output === null) return;
    const distanceFromBottom = output.scrollHeight - output.scrollTop - output.clientHeight;
    if (distanceFromBottom < 48) output.scrollTop = output.scrollHeight;
  }, [uart]);

  // Enter sends (PRD §F-SER-2). LF-only terminator: the Windows stdio backend
  // drops '\r' bytes (char-win-stdio.c), so CRLF would starve line readers.
  const send = (): void => {
    bridge.sim.sendUart({ data: `${input}\n` }).catch((err) => {
      console.error('[BB-UI] sendUart failed:', err);
    });
    setInput('');
  };

  const canSend = sendable(status);

  return (
    <div className="flex min-w-0 flex-1 flex-col bg-slate-950 text-slate-200">
      <div className="flex h-7 shrink-0 items-center gap-2 border-b border-slate-800 px-2.5">
        <span
          aria-hidden
          className={`h-1.5 w-1.5 rounded-full ${canSend ? 'bg-emerald-400 shadow-[0_0_0_3px_rgba(52,211,153,0.12)]' : 'bg-slate-600'}`}
        />
        <span className="font-mono text-[9px] font-semibold tracking-wider text-slate-400">UART0</span>
        <button
          type="button"
          className="ml-auto inline-flex h-5 cursor-pointer items-center gap-1 rounded border-0 bg-transparent px-1.5 text-[9px] text-slate-500 transition-colors hover:bg-slate-800 hover:text-slate-300 disabled:cursor-not-allowed disabled:opacity-40"
          disabled={uart === ''}
          title={t('serial.clear')}
          aria-label={t('serial.clear')}
          onClick={clearUart}
        >
          <Icon name="trash" size={10} />
          {t('serial.clear')}
        </button>
      </div>
      <div
        ref={outputRef}
        className="min-h-0 flex-1 overflow-auto px-3 py-2 font-mono text-[11px] leading-4 text-emerald-300"
      >
        <pre className="m-0 whitespace-pre-wrap break-words">{uart || t('serial.idle')}</pre>
      </div>
      <div className="flex shrink-0 gap-1.5 border-t border-slate-800 p-1.5">
        <input
          className="h-7 min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-900 px-2 font-mono text-[11px] text-emerald-200 outline-none transition-colors placeholder:text-slate-600 focus:border-indigo-400 disabled:cursor-not-allowed disabled:opacity-60"
          placeholder={canSend ? t('serial.placeholder') : t('serial.placeholderDisabled')}
          value={input}
          maxLength={INPUT_MAX}
          disabled={!canSend}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') send(); }}
        />
        <button
          type="button"
          className="h-7 shrink-0 cursor-pointer rounded-md border border-indigo-500/40 bg-indigo-500/15 px-3 text-[10px] font-medium text-indigo-200 transition-colors hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:opacity-40"
          disabled={!canSend}
          onClick={send}
        >
          {t('serial.send')}
        </button>
      </div>
    </div>
  );
}
