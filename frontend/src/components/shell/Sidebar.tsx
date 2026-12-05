import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import type { Conn } from "../../api/client";
import type { Overview } from "../../api/types";
import { fmtClock, fmtInt } from "../../lib/format";
import { go, NAV, ROUTES, type Route } from "../../lib/routes";
import {
  BrandMark,
  HashText,
  IconBars,
  IconChain,
  IconChevronLeft,
  IconFile,
  IconFingerprint,
  IconGrid,
  IconRows,
  IconScan,
  IconShield,
  IconWave,
  Tooltip,
} from "../ui";

const CONN_LABEL: Record<Conn, string> = { connecting: "connecting", live: "live", polling: "polling", offline: "offline" };

const ICON: Partial<Record<Route, (p: { size?: number }) => ReactElement>> = {
  overview: IconGrid,
  calls: IconRows,
  agents: IconShield,
  live: IconWave,
  inspect: IconScan,
  ledger: IconChain,
  policy: IconFile,
  benchmark: IconBars,
};

export function Sidebar({
  route,
  data,
  conn,
  updatedAt,
  rail,
  onToggleRail,
}: {
  route: Route;
  data: Overview | null;
  conn: Conn;
  updatedAt: number | null;
  rail: boolean;
  onToggleRail: () => void;
}) {
  const open = data?.breakers_summary.open ?? 0;
  const ledgerBroken = data ? !data.ledger_summary.ok : false;
  const offline = conn === "offline";
  const navRef = useRef<HTMLElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ y: number; h: number; ready: boolean } | null>(null);
  const [hashOpen, setHashOpen] = useState(false);

  // Subtle active indicator slides cleanly between nav items.
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const place = () => {
      const el = nav.querySelector<HTMLElement>('.nav-item[aria-current="page"]');
      if (!el) return setMark(null);
      setMark((m) => ({ y: el.offsetTop, h: el.offsetHeight, ready: m !== null }));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [route, rail]);

  useEffect(() => {
    if (!hashOpen) return;
    const onDown = (e: MouseEvent) => {
      if (!popRef.current?.contains(e.target as Node)) setHashOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHashOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [hashOpen]);

  const connTip = offline
    ? `API unreachable. Retrying every 2 s.${updatedAt ? ` Last data ${fmtClock(updatedAt)}.` : ""}`
    : conn === "polling"
      ? "Server-sent events dropped; polling /v1/overview every 2 s."
      : "Server-sent events, one snapshot every 0.75 s.";

  return (
    <div className="sidebar-col">
      <aside className="sidebar" aria-label="Primary">
        <div className="brand-row">
          <a className="brand" href="#/" aria-label="Voice Guard website" title={rail ? "Voice Guard website" : undefined}>
            <span className="brand-mark">
              <BrandMark size={18} />
            </span>
            <span className="brand-text">
              <span className="brand-name">Voice Guard</span>
              <span className="brand-sub">Yubi · Guardrail</span>
            </span>
          </a>
        </div>

        <nav className="nav" aria-label="Sections" ref={navRef}>
          {mark && (
            <span className={`nav-mark ${mark.ready ? "is-ready" : ""}`} aria-hidden="true" style={{ transform: `translateY(${mark.y}px)`, height: mark.h }} />
          )}
          {NAV.map((g) => (
            <div key={g.group} role="group" aria-labelledby={`nav-${g.group}`} className="nav-sec">
              <div className="nav-group micro" id={`nav-${g.group}`}>
                <span>{g.group}</span>
              </div>
              {g.items.map((it) => {
                const n = ROUTES.indexOf(it) + 1;
                const Icon = ICON[it.id];
                const badge =
                  it.id === "agents" && open > 0 && !offline ? (
                    <span className="nav-badge" aria-label={`${open} quarantined`}>
                      {open}
                    </span>
                  ) : it.id === "ledger" && ledgerBroken && !offline ? (
                    <span className="nav-badge warn">!</span>
                  ) : null;
                return (
                  <button
                    key={it.id}
                    type="button"
                    className="nav-item"
                    aria-current={route === it.id ? "page" : undefined}
                    aria-keyshortcuts={String(n)}
                    aria-label={rail ? `${it.label}${badge ? (it.id === "agents" ? `, ${open} quarantined` : ", chain broken") : ""}` : undefined}
                    title={rail ? `${it.label} (${n})` : undefined}
                    onClick={() => go(it.id)}
                  >
                    <span className="nav-ico" aria-hidden="true">
                      {Icon && <Icon size={15} />}
                      {badge && rail && <span className="nav-dot" />}
                    </span>
                    <span className="nav-label trunc">{it.label}</span>
                    {badge ?? (
                      <span className="nav-key" aria-hidden="true">
                        {n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className={`side-foot ${offline ? "is-offline" : ""}`} ref={popRef}>
          <div className="side-status">
            <Tooltip align="start" content={connTip}>
              <span className={`conn ${conn}`} tabIndex={0} role="status" aria-live="polite">
                <span className="conn-dot" aria-hidden="true" />
                <span className="conn-t">{CONN_LABEL[conn]}</span>
              </span>
            </Tooltip>
            <button
              type="button"
              className={`hash-trigger ${hashOpen ? "is-open" : ""}`}
              aria-expanded={hashOpen}
              aria-haspopup="dialog"
              aria-label="Hash and policy details"
              title="Hash & policy details"
              onClick={() => setHashOpen((o) => !o)}
            >
              <IconFingerprint size={14} />
              <span className="hash-trigger-t">Hashes</span>
            </button>
          </div>

          {hashOpen && (
            <div className="rail-popover" role="dialog" aria-label="Ledger and policy hashes">
              <div className="rail-pop-h">
                <span className="micro">Integrity & policy</span>
                <span className={`mono t-11 ${ledgerBroken ? "ink-err" : "ink-2"}`}>{data ? (ledgerBroken ? "broken" : "verified") : "—"}</span>
              </div>
              <dl className="rail-pop-kv">
                <dt className="micro">Policy</dt>
                <dd className="mono t-12 trunc" title={data?.metrics.policy}>
                  {data?.metrics.policy ?? "—"}
                </dd>
                <dt className="micro">Ledger head</dt>
                <dd>
                  <HashText value={data?.metrics.ledger_head} chars={14} label="ledger head hash" align="start" />
                </dd>
                <dt className="micro">Merkle root</dt>
                <dd>
                  <HashText value={data?.ledger_summary.merkle_root} chars={14} label="Merkle root" align="start" />
                </dd>
                <dt className="micro">Entries</dt>
                <dd className="mono t-12">{data ? fmtInt(data.ledger_summary.length) : "—"}</dd>
              </dl>
            </div>
          )}

          <button
            type="button"
            className="rail-toggle"
            onClick={onToggleRail}
            aria-pressed={rail}
            aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
            title={rail ? "Expand sidebar" : "Collapse sidebar"}
          >
            <IconChevronLeft size={14} />
            <span className="rail-toggle-t">Collapse</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
