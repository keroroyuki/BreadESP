// PRD: §F-EXT-3 — Local peripheral catalog panel (dev-plan P5.2, the "offline
// marketplace"). Lists the packages discovered in the local peripherals root
// (~/.breadesp/peripherals by default) with their manifest metadata and
// status, and loads one into the Bridge registry on explicit click — after
// which its kinds appear in the palette above (registryTick re-render).
// All display decisions live in marketplaceDraft.ts (pure, unit-tested).
import { useEffect } from 'react';
import type { CSSProperties } from 'react';
import { useMarketplaceStore } from '../../store/marketplaceStore';
import { toast } from '../../store/toastStore';
import { useT } from '../../i18n';
import { canLoad, catalogSummary, entrySubtitle, entryTitle, kindsLine, statusLabel } from './marketplaceDraft';
import { Button } from '../ui/Button';

const STATUS_COLORS: Record<string, { fg: string; bg: string; border: string }> = {
  loaded: { fg: '#166534', bg: '#f0fdf4', border: '#bbf7d0' },
  ready: { fg: '#1e40af', bg: '#eff6ff', border: '#bfdbfe' },
  incompatible: { fg: '#92400e', bg: '#fffbeb', border: '#fde68a' },
  invalid: { fg: '#991b1b', bg: '#fef2f2', border: '#fecaca' },
};

export function Marketplace() {
  const rootDir = useMarketplaceStore((s) => s.rootDir);
  const entries = useMarketplaceStore((s) => s.entries);
  const scanning = useMarketplaceStore((s) => s.scanning);
  const loading = useMarketplaceStore((s) => s.loading);
  const error = useMarketplaceStore((s) => s.error);
  const notice = useMarketplaceStore((s) => s.notice);
  const scan = useMarketplaceStore((s) => s.scan);
  const load = useMarketplaceStore((s) => s.load);
  const t = useT();

  // Scan on mount: feeds the panel and re-mirrors kinds the Bridge session
  // already loaded (a renderer reload loses this process's registry stubs).
  useEffect(() => {
    void useMarketplaceStore.getState().scan();
  }, []);

  // T1.5: the store keeps its notice/error fields (unit-tested contract), the
  // panel drains them into the global toast channel exactly once.
  useEffect(() => {
    if (notice === null) return;
    toast.info(notice);
    useMarketplaceStore.setState({ notice: null });
  }, [notice]);
  useEffect(() => {
    if (error === null) return;
    toast.error(error);
    useMarketplaceStore.setState({ error: null });
  }, [error]);

  return (
    <section style={panel}>
      <div style={headRow}>
        <h3 className="m-0 text-xs font-semibold text-slate-700">{t('market.title')}</h3>
        <Button className="h-7 rounded-lg px-2 text-[10px]" disabled={scanning} onClick={() => void scan()}>
          {scanning ? t('market.scanning') : t('market.rescan')}
        </Button>
      </div>
      {rootDir !== null && (
        <div style={rootLine} title={rootDir}>{t('market.root', { dir: rootDir })}</div>
      )}
      {entries.map((e) => {
        const label = statusLabel(e);
        const colors = STATUS_COLORS[label] ?? STATUS_COLORS.invalid;
        const subtitle = entrySubtitle(e);
        const kinds = kindsLine(e);
        return (
          <div key={e.dir} style={entryCard}>
            <div style={entryHead}>
              <span style={entryTitleStyle}>{entryTitle(e)}</span>
              <span style={{ ...badge, color: colors.fg, background: colors.bg, borderColor: colors.border }}>
                {label}
              </span>
            </div>
            {subtitle !== null && <div style={subLine}>{subtitle}</div>}
            {e.manifest?.description !== undefined && <div style={descLine}>{e.manifest.description}</div>}
            {kinds !== null && <div style={kindsLineStyle}>{kinds}</div>}
            {e.issues.map((issue) => (
              <div key={issue} style={issueLine}>{issue}</div>
            ))}
            {canLoad(e) && (
              <button style={loadBtn} disabled={loading[e.dir] === true} onClick={() => void load(e.dir)}>
                {loading[e.dir] === true ? t('market.loading') : t('market.load')}
              </button>
            )}
          </div>
        );
      })}
      {rootDir !== null && entries.length === 0 && !scanning && (
        <div style={emptyLine}>{t('market.empty')}</div>
      )}
      {entries.length > 0 && <div style={summaryLine}>{catalogSummary(entries)}</div>}
    </section>
  );
}

const panel: CSSProperties = {
  borderTop: '1px solid #e2e8f0',
  padding: 12,
  maxHeight: '42%',
  overflowY: 'auto',
  fontSize: 12,
  background: '#f8fafc',
};
const headRow: CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 };
const rootLine: CSSProperties = {
  color: '#94a3b8',
  fontSize: 10,
  fontFamily: 'ui-monospace, monospace',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  marginBottom: 6,
};
const entryCard: CSSProperties = {
  border: '1px solid #e2e8f0',
  borderRadius: 10,
  padding: 8,
  marginBottom: 8,
  background: '#fff',
  display: 'flex',
  flexDirection: 'column',
  gap: 3,
};
const entryHead: CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 };
const entryTitleStyle: CSSProperties = { fontWeight: 600, color: '#1f2937' };
const badge: CSSProperties = {
  fontSize: 9,
  border: '1px solid',
  borderRadius: 3,
  padding: '0 4px',
  flexShrink: 0,
  textTransform: 'uppercase',
};
const subLine: CSSProperties = { color: '#64748b', fontFamily: 'ui-monospace, monospace', fontSize: 10 };
const descLine: CSSProperties = { color: '#475569' };
const kindsLineStyle: CSSProperties = { color: '#334155', fontFamily: 'ui-monospace, monospace', fontSize: 10 };
const issueLine: CSSProperties = { color: '#991b1b', fontSize: 11 };
const emptyLine: CSSProperties = { color: '#64748b', lineHeight: 1.4 };
const summaryLine: CSSProperties = { color: '#64748b', marginTop: 2 };
const btn: CSSProperties = { padding: '2px 8px', fontSize: 11, cursor: 'pointer' };
const loadBtn: CSSProperties = { ...btn, alignSelf: 'flex-start' };
