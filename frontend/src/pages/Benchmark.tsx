import { useState } from "react";
import { api, reportError, useApi } from "../api/client";
import type { BenchmarkStatus, CategoryScore, RunStats } from "../api/types";
import { Reliability, VerdictMix } from "../components/charts";
import {
  Button,
  Callout,
  Card,
  CheckBadge,
  Drawer,
  EmptyState,
  ErrorState,
  IconSliders,
  KpiRow,
  KpiTile,
  SegmentedControl,
  SkeletonRows,
  Slider,
} from "../components/ui";
import { fmtFixed, fmtInt, fmtPct, fmtUs, human } from "../lib/format";
import { TIER_LABEL } from "../lib/labels";
import { toast } from "../lib/toast";

type BenchTab = "gates" | "categories" | "runs" | "calibration";

export function Benchmark() {
  const [calls, setCalls] = useState(5000);
  const [evalCalls, setEvalCalls] = useState(2000);
  const [starting, setStarting] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tab, setTab] = useState<BenchTab>("gates");
  const st = useApi(() => api.benchmark(), [], 1500);
  const s = st.data;
  const r = s?.report ?? null;

  const run = async () => {
    setStarting(true);
    try {
      await api.runBenchmark(calls, evalCalls, 1000);
      toast("Benchmark started");
      await st.reload();
    } catch (e) {
      reportError(e, "Could not start the benchmark");
    } finally {
      setStarting(false);
    }
  };

  if (!s && st.error) {
    return <ErrorState title="Could not load the benchmark report" detail={st.error} onRetry={() => void st.reload()} />;
  }

  if (!s) {
    return (
      <>
        <KpiRow cols={3}>
          {["Replay throughput", "Latency p50", "Held-out macro-F1"].map((l) => (
            <KpiTile key={l} label={l} value="" loading />
          ))}
        </KpiRow>
        <Card title="Benchmark report">
          <SkeletonRows rows={2} label="Loading benchmark report" />
        </Card>
      </>
    );
  }

  if (!r) {
    return (
      <>
        <Card
          title="Benchmark report"
          actions={
            <Button variant="primary" size="sm" icon={<IconSliders size={13} />} onClick={() => setDrawerOpen(true)}>
              Run benchmark
            </Button>
          }
        >
          <EmptyState
            title="No benchmark report found"
            action={
              <Button variant="primary" size="sm" onClick={() => setDrawerOpen(true)}>
                Run benchmark
              </Button>
            }
          >
            Run <code>make run</code> on the CLI, or start an in-app run here.
          </EmptyState>
        </Card>
        {drawerOpen && (
          <BenchmarkDrawer
            s={s}
            calls={calls}
            setCalls={setCalls}
            evalCalls={evalCalls}
            setEvalCalls={setEvalCalls}
            starting={starting}
            onRun={run}
            onClose={() => setDrawerOpen(false)}
          />
        )}
      </>
    );
  }

  const d = r.day_replay;
  const h = r.heldout_adversarial;
  const a = r.environment.assumptions;
  const cats = Array.from(new Set([...Object.keys(d.per_category), ...Object.keys(h.per_category)])).sort();

  return (
    <>
      <KpiRow cols={3} label="Benchmark headline">
        <KpiTile
          label="Replay throughput"
          value={fmtInt(d.throughput_calls_per_s)}
          num={d.throughput_calls_per_s}
          format={fmtInt}
          unit="calls/s"
          sub={`${fmtInt(d.calls)} calls in ${fmtFixed(d.audit_wall_s, 1)} s · ${fmtInt(d.dropped_audits)} dropped`}
        />
        <KpiTile
          label="Latency p50"
          value={fmtUs(d.latency_us_per_call.p50)}
          num={d.latency_us_per_call.p50}
          format={fmtUs}
          sub={`p99 ${fmtUs(d.latency_us_per_call.p99)} · ${fmtInt(d.clean_calls_flagged)}/${fmtInt(d.clean_calls)} clean flagged`}
        />
        <KpiTile
          label="Held-out macro-F1"
          value={fmtFixed(h.macro_f1, 3)}
          num={h.macro_f1}
          format={(v) => fmtFixed(v, 3)}
          sub={`P ${fmtFixed(h.micro_precision, 3)} · R ${fmtFixed(h.micro_recall, 3)} · ${d.breaker ? `${d.breaker.rogue_quarantined}/${d.breaker.rogue_agents} rogue caught` : "—"}`}
        />
      </KpiRow>

      <Card
        title={s.report_source === "disk" ? "Last CLI report" : "In-app benchmark run"}
        sub={`${r.environment.platform.split("-with")[0]} · ${r.environment.cpu_count} CPUs · Python ${r.environment.python}`}
        flush={tab === "gates" || tab === "categories"}
        actions={
          <>
            <SegmentedControl
              label="Benchmark report view"
              value={tab}
              onChange={setTab}
              options={[
                { value: "gates", label: "Gates" },
                { value: "categories", label: "Categories" },
                { value: "runs", label: "Replay vs. Held-out" },
                { value: "calibration", label: "Calibration" },
              ]}
            />
            <Button variant="primary" size="sm" icon={<IconSliders size={13} />} onClick={() => setDrawerOpen(true)}>
              {s.running ? `Running ${Math.round(s.progress_pct)}%` : "Run benchmark"}
            </Button>
          </>
        }
        footer={<span>Synthetic evaluation data (`seed {r.environment.seed}`); values as reported by the auditor.</span>}
      >
        <div key={tab} className="tab-panel">
          {tab === "gates" && (
            <div className="table-wrap">
              <table className="table dense">
                <caption className="sr-only">Invariant gates from the benchmark</caption>
                <tbody>
                  <Check
                    ok={r.sample_data_audit ? r.sample_data_audit.ledger_ok : null}
                    label="Sample data: ledger valid"
                    v={r.sample_data_audit ? `${r.sample_data_audit.exact_match}/${r.sample_data_audit.calls} exact · P ${fmtFixed(r.sample_data_audit.precision, 3)} R ${fmtFixed(r.sample_data_audit.recall, 3)}` : undefined}
                  />
                  <Check ok={d.dropped_audits === 0 && h.dropped_audits === 0} label="Zero dropped audits" v={`${fmtInt(d.dropped_audits + h.dropped_audits)} dropped`} />
                  <Check ok={d.engine_failures === 0} label="Zero engine failures" v={`${fmtInt(d.engine_failures)} on replay`} />
                  <Check ok={d.ledger_all_chains_valid && h.ledger_all_chains_valid} label="All ledger chains valid" v={`root ${d.ledger_global_merkle_root.slice(0, 12)}…`} />
                  <Check
                    ok={r.ledger_tamper_drill ? r.ledger_tamper_drill.detected : null}
                    label="Tamper detected"
                    v={r.ledger_tamper_drill ? `forged #${r.ledger_tamper_drill.tampered_seq}, caught at #${r.ledger_tamper_drill.first_bad_seq}` : undefined}
                  />
                  <Check
                    ok={r.streaming_batch_parity ? r.streaming_batch_parity.mismatches === 0 : null}
                    label="Streaming = batch"
                    v={r.streaming_batch_parity ? `${r.streaming_batch_parity.mismatches} mismatches / ${fmtInt(r.streaming_batch_parity.calls)}` : undefined}
                  />
                  <Check
                    ok={r.burst ? r.burst.dropped === 0 && r.burst.max_queue_depth <= r.burst.queue_capacity : null}
                    label="Burst: zero drops, bounded queue"
                    v={r.burst ? `${fmtInt(r.burst.burst_calls)} calls · ${fmtFixed(r.burst.drain_s, 2)} s · ${fmtFixed(r.burst.headroom_vs_50cps_peak, 0)}× peak` : undefined}
                  />
                </tbody>
              </table>
            </div>
          )}

          {tab === "categories" && (
            <div className="table-wrap">
              <table className="table dense min-640">
                <caption className="sr-only">Per-category precision, recall and F1 for both runs</caption>
                <thead>
                  <tr>
                    <th scope="col">Category</th>
                    <th scope="col" className="r">Replay P</th>
                    <th scope="col" className="r">Replay R</th>
                    <th scope="col" className="r col-sep">n</th>
                    <th scope="col" className="r">Held-out P</th>
                    <th scope="col" className="r">Held-out R</th>
                    <th scope="col" className="r">F1</th>
                    <th scope="col" className="r">n</th>
                  </tr>
                </thead>
                <tbody>
                  {cats.map((c) => {
                    const x: CategoryScore | undefined = d.per_category[c];
                    const y: CategoryScore | undefined = h.per_category[c];
                    return (
                      <tr key={c}>
                        <td className="cell-trunc">{human(c)}</td>
                        <Score v={x?.precision} />
                        <Score v={x?.recall} />
                        <td className="r col-sep ink-3">{fmtInt(x?.support)}</td>
                        <Score v={y?.precision} />
                        <Score v={y?.recall} />
                        <Score v={y?.f1} />
                        <td className="r ink-3">{fmtInt(y?.support)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {tab === "runs" && (
            <div className="grid12 stretch">
              <div className="c-6">
                <RunCard
                  title="Day replay"
                  sub={
                    a?.replay_violation_rate_healthy_agents !== undefined
                      ? `${fmtPct(a.replay_violation_rate_healthy_agents, 0)} violating healthy, ${fmtPct(a.replay_rogue_agent_share ?? null, 0)} rogue`
                      : "synthetic day"
                  }
                  s={d}
                />
              </div>
              <div className="c-6">
                <RunCard
                  title="Held-out adversarial"
                  sub={
                    a?.adversarial_violation_rate !== undefined
                      ? `unseen phrasings, ${fmtPct(a.adversarial_violation_rate, 0)} violating, ${fmtPct(a.adversarial_obfuscation_rate ?? null, 0)} obfuscated`
                      : "unseen phrasings"
                  }
                  s={h}
                />
              </div>
            </div>
          )}

          {tab === "calibration" &&
            (r.tier2_calibration_heldout ? (
              <div className="stack g-3">
                <span className="micro">
                  ECE {fmtFixed(r.tier2_calibration_heldout.ece, 3)} · {fmtInt(r.tier2_calibration_heldout.samples)} held-out samples
                </span>
                <Reliability bins={r.tier2_calibration_heldout.reliability} />
              </div>
            ) : (
              <EmptyState title="Calibration curve unavailable">No calibration diagram recorded in this report.</EmptyState>
            ))}
        </div>
      </Card>

      {drawerOpen && (
        <BenchmarkDrawer
          s={s}
          calls={calls}
          setCalls={setCalls}
          evalCalls={evalCalls}
          setEvalCalls={setEvalCalls}
          starting={starting}
          onRun={run}
          onClose={() => setDrawerOpen(false)}
        />
      )}
    </>
  );
}

function BenchmarkDrawer({
  s,
  calls,
  setCalls,
  evalCalls,
  setEvalCalls,
  starting,
  onRun,
  onClose,
}: {
  s: BenchmarkStatus;
  calls: number;
  setCalls: (n: number) => void;
  evalCalls: number;
  setEvalCalls: (n: number) => void;
  starting: boolean;
  onRun: () => Promise<void>;
  onClose: () => void;
}) {
  return (
    <Drawer
      label="In-app benchmark runner"
      onClose={onClose}
      header={
        <div className="stack g-1">
          <span className="micro">Benchmark runner</span>
          <span className="t-16 w-600">Run in-app benchmark</span>
        </div>
      }
    >
      <Callout tone="info" mark="i">
        <b>Synthetic data.</b> Generator and detectors share an author, so scores represent an upper bound.
      </Callout>

      <Card>
        <div className="stack g-4">
          <Slider label="Replay calls" value={calls} min={500} max={50000} step={500} onChange={setCalls} format={fmtInt} disabled={s.running} />
          <Slider label="Held-out adversarial calls" value={evalCalls} min={200} max={20000} step={200} onChange={setEvalCalls} format={fmtInt} disabled={s.running} />
          <Button variant="primary" onClick={onRun} loading={starting || s.running} className="self-start">
            {s.running ? "Running…" : "Start benchmark"}
          </Button>
          {s.running && (
            <div className="stack g-2">
              <div className="row between t-12">
                <span>{s.phase.replace(/_/g, " ")}</span>
                <span className="num ink-3">
                  {fmtInt(s.completed)} / {fmtInt(s.total)} · {fmtInt(s.live_cps)} calls/s
                </span>
              </div>
              <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.progress_pct)} aria-label="Benchmark progress">
                <div style={{ width: `${s.progress_pct}%` }} />
              </div>
            </div>
          )}
          {s.error && (
            <Callout tone="error" mark="!">
              <b>Run failed.</b> {s.error}
            </Callout>
          )}
        </div>
      </Card>
    </Drawer>
  );
}

function Score({ v }: { v: number | undefined }) {
  if (v === undefined) return <td className="r ink-3">—</td>;
  return <td className="r">{v.toFixed(3)}</td>;
}

function Check({ ok, label, v }: { ok: boolean | null; label: string; v?: string }) {
  return (
    <tr>
      <td className="check-badge">{ok === null ? <span className="t-12 ink-3">n/a</span> : <CheckBadge ok={ok} />}</td>
      <td className="t-13">{label}</td>
      <td className="t-12 ink-2 right cell-trunc">{v ?? "not in this report"}</td>
    </tr>
  );
}

function RunCard({ title, sub, s }: { title: string; sub: string; s: RunStats }) {
  const tiers = Object.entries(s.violations_by_tier).sort((x, y) => y[1] - x[1]);
  return (
    <Card title={title} sub={sub} className="h-full">
      <div className="stack g-4">
        <VerdictMix counts={s.actions} label={`${title} verdicts`} />
        <dl className="kv compact">
          <dt>Calls · turns</dt>
          <dd className="num">
            {fmtInt(s.calls)} · {fmtInt(s.utterances)}
          </dd>
          <dt>Throughput</dt>
          <dd className="num">
            {fmtInt(s.throughput_calls_per_s)} calls/s <span className="ink-3">(wall {fmtFixed(s.end_to_end_wall_s, 1)} s)</span>
          </dd>
          <dt>Latency p50 / p95 / p99</dt>
          <dd className="num">
            {fmtUs(s.latency_us_per_call.p50)} / {fmtUs(s.latency_us_per_call.p95)} / {fmtUs(s.latency_us_per_call.p99)}
          </dd>
          <dt>Micro P / R</dt>
          <dd className="num">
            {fmtPct(s.micro_precision)} / {fmtPct(s.micro_recall)}
          </dd>
          <dt>Clean calls flagged</dt>
          <dd className="num">
            {fmtInt(s.clean_calls_flagged)} of {fmtInt(s.clean_calls)}
          </dd>
          <dt>Caught by layer</dt>
          <dd className="t-12">{tiers.map(([k, v]) => `${TIER_LABEL[k] ?? k} ${fmtInt(v)}`).join(" · ")}</dd>
          <dt>Breaker trips</dt>
          <dd className="num">{fmtInt(s.breaker_trips)}</dd>
        </dl>
      </div>
    </Card>
  );
}
