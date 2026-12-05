import { useState } from "react";
import { api, reportError, useApi } from "../api/client";
import { ACTIONS, type ActionName, type Overview as OverviewData, type RecentRow, type TrafficStatus } from "../api/types";
import { BarList, LatencyChart, Legend, STATUS_COLOR, VerdictBars } from "../components/charts";
import {
  Button,
  Callout,
  Card,
  DataTable,
  Drawer,
  EmptyState,
  ErrorState,
  Field,
  IconSliders,
  KpiRow,
  KpiTile,
  SegmentedControl,
  Select,
  SkeletonRows,
  Slider,
  VerdictBadge,
  type Column,
} from "../components/ui";
import { fmtClock, fmtDuration, fmtInt, fmtPct, fmtUs, human } from "../lib/format";
import { CATEGORY_HELP, TIER_LABEL } from "../lib/labels";
import { toast } from "../lib/toast";

type OverviewTab = "verdicts" | "latency" | "breakdown" | "recent";

export function Overview({
  data,
  stale,
  updatedAt,
  openCall,
}: {
  data: OverviewData | null;
  stale: boolean;
  updatedAt: number | null;
  openCall: (id: string) => void;
}) {
  const policy = useApi(() => api.policy(), []);
  const [tab, setTab] = useState<OverviewTab>("verdicts");
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (!data) {
    if (stale) return <ErrorState title="Cannot reach the auditor API" detail="No overview has been received. Retrying every 2 s." />;
    return (
      <>
        <KpiRow cols={3}>
          {["Calls audited", "Halted", "Audit latency p50"].map((l) => (
            <KpiTile key={l} label={l} value="" loading />
          ))}
        </KpiRow>
        <Card title="Verdicts per second">
          <SkeletonRows rows={2} label="Loading telemetry" />
        </Card>
      </>
    );
  }

  const m = data.metrics;
  const halts = m.actions.HALT ?? 0;
  const lastMinute = ACTIONS.reduce<Record<ActionName, number>>(
    (acc, a) => ({ ...acc, [a]: data.series.reduce((s, p) => s + p[a], 0) }),
    { PASS: 0, FLAG: 0, ESCALATE: 0, HALT: 0 },
  );
  const lastMinTotal = ACTIONS.reduce((s, a) => s + lastMinute[a], 0);
  const cats = Object.entries(m.categories).sort((a, b) => b[1] - a[1]);
  const tiers = Object.entries(m.tiers).sort((a, b) => b[1] - a[1]);
  const mlHalt = policy.data?.compiled_summary.enforcement.ml_halt_confidence;

  return (
    <>
      {stale && (
        <Callout tone="error" mark="!">
          <b>API unreachable.</b> Figures are frozen at {fmtClock(updatedAt)} and are not live. Retrying every 2 s.
        </Callout>
      )}

      <KpiRow cols={3} label="Key metrics">
        <KpiTile
          label="Calls audited"
          value={fmtInt(m.calls)}
          num={m.calls}
          format={fmtInt}
          sub={`${fmtInt(lastMinTotal)} in 60s · queue ${fmtInt(m.queue.depth)}/${fmtInt(m.queue.capacity)} · up ${fmtDuration(m.uptime_s)}`}
          stale={stale}
          spark={{ values: data.series.map((p) => p.calls), color: "var(--s1)" }}
        />
        <KpiTile
          label="Halted"
          value={fmtInt(halts)}
          num={halts}
          format={fmtInt}
          unit={m.calls ? fmtPct(halts / m.calls) : undefined}
          sub={`${fmtInt(m.actions.ESCALATE ?? 0)} escalated · ${fmtInt(data.breakers_summary.open)} quarantined`}
          stale={stale}
          spark={{ values: data.series.map((p) => p.HALT), color: "var(--halt)" }}
        />
        <KpiTile
          label="Audit latency p50"
          value={fmtUs(m.latency_us.p50)}
          num={m.latency_us.p50}
          format={fmtUs}
          sub={`p99 ${fmtUs(m.latency_us.p99)} · ${fmtInt(data.ledger_summary.length)} ledger entries`}
          stale={stale}
          spark={{ values: data.series.filter((p) => p.calls > 0).map((p) => p.p50_us), color: "var(--s1)" }}
        />
      </KpiRow>

      <Card
        title="Live telemetry"
        sub={data.traffic.running ? `streaming ${fmtInt(data.traffic.rate_cps)} calls/s` : "last 60 s"}
        flush={tab === "recent"}
        actions={
          <>
            <SegmentedControl
              label="Telemetry view"
              value={tab}
              onChange={setTab}
              options={[
                { value: "verdicts", label: "Verdicts / s" },
                { value: "latency", label: "Latency" },
                { value: "breakdown", label: "Breakdown" },
                { value: "recent", label: "Recent", count: data.recent.length || undefined },
              ]}
            />
            <Button variant={data.traffic.running ? "danger" : "primary"} size="sm" icon={<IconSliders size={13} />} onClick={() => setDrawerOpen(true)}>
              {data.traffic.running ? "Stream running" : "Simulate traffic"}
            </Button>
          </>
        }
      >
        <div key={tab} className="tab-panel">
          {tab === "verdicts" &&
            (lastMinTotal === 0 ? (
              <EmptyState
                title="No traffic in the last minute"
                action={
                  <Button variant="primary" size="sm" onClick={() => setDrawerOpen(true)}>
                    Simulate traffic
                  </Button>
                }
              >
                Start a synthetic stream or run a batch to watch verdicts arrive live.
              </EmptyState>
            ) : (
              <div className="stack g-3">
                <VerdictBars series={data.series} height={272} />
                <Legend
                  label="Verdicts in the last 60 s"
                  items={[...ACTIONS].reverse().map((a) => ({
                    key: a,
                    label: a,
                    color: STATUS_COLOR[a],
                    value: fmtInt(lastMinute[a]),
                    pct: fmtPct(lastMinute[a] / lastMinTotal),
                  }))}
                />
              </div>
            ))}

          {tab === "latency" &&
            (lastMinTotal === 0 ? (
              <EmptyState title="No calls in the last minute">Latency percentiles appear once audited turns arrive.</EmptyState>
            ) : (
              <LatencyChart series={data.series} height={240} />
            ))}

          {tab === "breakdown" &&
            (cats.length === 0 && tiers.length === 0 ? (
              <EmptyState title="No violations caught yet">Category and detector breakdowns populate as findings are recorded.</EmptyState>
            ) : (
              <div className="grid12">
                <div className="c-7">
                  <div className="stack g-2">
                    <span className="micro">Violations by category</span>
                    <BarList label="Violations by category" rows={cats.slice(0, 8).map(([k, v]) => ({ key: k, label: human(k), value: v, hint: CATEGORY_HELP[k] }))} />
                  </div>
                </div>
                <div className="c-5">
                  <div className="stack g-3">
                    <span className="micro">Detector layer</span>
                    <BarList label="Violations by detector layer" rows={tiers.map(([k, v]) => ({ key: k, label: TIER_LABEL[k] ?? k, value: v }))} />
                    <p className="t-12 ink-3">
                      Deterministic rules decide first. ML-only criticals escalate to a human
                      {mlHalt !== undefined ? <> unless p ≥ <span className="mono">{mlHalt}</span></> : null}.
                    </p>
                  </div>
                </div>
              </div>
            ))}

          {tab === "recent" && <RecentTable rows={data.recent.slice(0, 15)} openCall={openCall} maxHeight="420px" />}
        </div>
      </Card>

      {drawerOpen && <TrafficDrawer status={data.traffic} disabled={stale} onClose={() => setDrawerOpen(false)} />}
    </>
  );
}

export function RecentTable({
  rows,
  openCall,
  loading,
  error,
  maxHeight,
  emptyHint,
}: {
  rows: RecentRow[] | null;
  openCall: (id: string) => void;
  loading?: boolean;
  error?: string | null;
  maxHeight?: number | string;
  emptyHint?: string;
}) {
  const cols: Column<RecentRow>[] = [
    { key: "call", header: "Call", render: (r) => r.call_id, mono: true, truncate: true, width: "24%" },
    { key: "agent", header: "Agent", render: (r) => r.agent_id, mono: true, truncate: true, width: "17%" },
    { key: "verdict", header: "Verdict", render: (r) => <VerdictBadge action={r.action} />, width: 124 },
    {
      key: "findings",
      header: "Findings",
      render: (r) => (r.categories.length ? r.categories.map(human).join(", ") : <span className="ink-3">—</span>),
      truncate: true,
    },
    { key: "lat", header: "Latency", render: (r) => fmtUs(r.latency_us), align: "right", width: 96 },
    { key: "seq", header: "Ledger #", render: (r) => <span className="ink-3">{r.ledger_seq}</span>, align: "right", width: 92 },
  ];
  return (
    <DataTable
      caption="Audited calls"
      rows={rows}
      columns={cols}
      rowKey={(r) => r.call_id}
      rowLabel={(r) => `Open call ${r.call_id}, verdict ${r.action}`}
      onRowClick={(r) => openCall(r.call_id)}
      loading={loading}
      error={error}
      maxHeight={maxHeight}
      minWidth={700}
      empty={{ title: "No calls audited yet", hint: emptyHint ?? "Open Simulate traffic on Overview, or stream a call on Live call." }}
    />
  );
}

function TrafficDrawer({ status, disabled, onClose }: { status: TrafficStatus; disabled: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<"stream" | "batch">("stream");
  const [rate, setRate] = useState(20);
  const [streamViolating, setStreamViolating] = useState(0.03);
  const [batchViolating, setBatchViolating] = useState(0.25);
  const [obf, setObf] = useState(0.35);
  const [rogue, setRogue] = useState(0.08);
  const [n, setN] = useState(500);
  const [family, setFamily] = useState("heldout");
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setBusy(true);
    try {
      const s = await api.trafficStart({ rate_cps: rate, violation_rate: streamViolating, obfuscation_rate: obf, rogue_share: rogue });
      toast(`Streaming ${fmtInt(s.rate_cps)} calls/s`);
    } catch (e) {
      reportError(e, "Could not start the stream");
    } finally {
      setBusy(false);
    }
  };
  const stop = async () => {
    setBusy(true);
    try {
      await api.trafficStop();
      toast("Stream stopped");
    } catch (e) {
      reportError(e, "Could not stop the stream");
    } finally {
      setBusy(false);
    }
  };
  const batch = async () => {
    setBusy(true);
    try {
      const r = await api.simulate(n, batchViolating, family, obf);
      toast(`Audited ${fmtInt(r.audited)} calls in ${r.seconds}s — ${fmtInt(r.actions.HALT)} halted, ${fmtInt(r.actions.ESCALATE)} escalated`);
      onClose();
    } catch (e) {
      reportError(e, "Batch failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      label="Synthetic traffic"
      onClose={onClose}
      header={
        <div className="stack g-1">
          <span className="micro">Traffic generator</span>
          <div className="row g-3">
            <span className="t-16 w-600">Simulate voice traffic</span>
            <span className="mono t-12 ink-3">{status.running ? `running · ${fmtInt(status.generated)} sent` : "idle"}</span>
          </div>
        </div>
      }
    >
      <SegmentedControl
        label="Traffic mode"
        value={mode}
        onChange={setMode}
        options={[
          { value: "stream", label: "Live stream" },
          { value: "batch", label: "Batch run" },
        ]}
      />

      {mode === "stream" ? (
        <Card>
          <div className="stack g-4">
            <Slider label="Rate" value={rate} min={1} max={200} step={1} onChange={setRate} format={(v) => `${v}/s`} disabled={status.running} />
            <Slider label="Violating calls, healthy builds" value={streamViolating} min={0} max={0.5} step={0.01} onChange={setStreamViolating} format={(v) => fmtPct(v, 0)} disabled={status.running} />
            <Slider label="Obfuscated violations" value={obf} min={0} max={1} step={0.05} onChange={setObf} format={(v) => fmtPct(v, 0)} disabled={status.running} />
            <Slider
              label="Rogue builds"
              value={rogue}
              min={0}
              max={0.5}
              step={0.01}
              onChange={setRogue}
              format={(v) => fmtPct(v, 0)}
              hint="Rogue builds violate far more often than healthy ones, so only they trip breakers."
              disabled={status.running}
            />
            <div className="row between">
              {status.running ? (
                <Button variant="danger" onClick={stop} loading={busy} disabled={disabled}>
                  Stop stream
                </Button>
              ) : (
                <Button variant="primary" onClick={start} loading={busy} disabled={disabled}>
                  Start stream
                </Button>
              )}
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="stack g-4">
            <Slider label="Calls" value={n} min={50} max={5000} step={50} onChange={setN} format={fmtInt} />
            <Slider label="Calls with a violation" value={batchViolating} min={0} max={1} step={0.05} onChange={setBatchViolating} format={(v) => fmtPct(v, 0)} />
            <Slider label="Obfuscated violations" value={obf} min={0} max={1} step={0.05} onChange={setObf} format={(v) => fmtPct(v, 0)} />
            <Field label="Phrasings">
              <Select
                value={family}
                onChange={(e) => setFamily(e.target.value)}
                options={[
                  { value: "heldout", label: "Held out — never seen in training" },
                  { value: "train", label: "Training phrasings" },
                  { value: "all", label: "All phrasings" },
                ]}
              />
            </Field>
            <Button variant="primary" onClick={batch} loading={busy} disabled={disabled} className="self-start">
              Audit {fmtInt(n)} calls
            </Button>
          </div>
        </Card>
      )}
    </Drawer>
  );
}
