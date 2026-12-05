import { useEffect, useRef, useState } from "react";
import { actionName, api, ApiError, reportError, useApi } from "../api/client";
import type { ActionName, Preset, SessionState, StreamDecision, Utterance, Verdict, Violation } from "../api/types";
import { FindingList } from "../components/call/Findings";
import { maskDigits, Transcript } from "../components/call/Transcript";
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  ErrorState,
  IconPause,
  IconPlay,
  IconReset,
  IconSliders,
  IconStep,
  Input,
  LinkButton,
  MilestoneStrip,
  NeutralBadge,
  ProbabilityBar,
  SegmentedControl,
  SkeletonRows,
  Toggle,
  VerdictBadge,
} from "../components/ui";
import { fmtUs, productName } from "../lib/format";
import { CLASSIFIER_LABELS } from "../lib/labels";
import { toast } from "../lib/toast";

const BLANK: Preset = {
  key: "blank",
  title: "Blank call",
  tag: "OPEN",
  note: "An empty personal-loan sales session. Type agent and customer turns and watch each one get audited, then press End call.",
  transcript: {
    call_id: "lab-blank",
    agent_id: "agent-console",
    product: "personal_loan",
    call_type: "sales",
    started_at: "2026-12-01T11:15:00+05:30",
    utterances: [],
  },
};

const HALTED_409 = "Session is halted — further turns are refused (409)";
const VERDICT_TAGS = ["PASS", "FLAG", "ESCALATE", "HALT"];
const rank = (a: ActionName) => ["PASS", "FLAG", "ESCALATE", "HALT"].indexOf(a);

export function LiveCall({ openCall }: { openCall: (id: string) => void }) {
  const presets = useApi(() => api.presets(), []);
  const [sel, setSel] = useState<Preset | null>(null);
  const [sid, setSid] = useState<string | null>(null);
  const [fed, setFed] = useState(0);
  const [extra, setExtra] = useState<Utterance[]>([]);
  const [state, setState] = useState<SessionState | null>(null);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [action, setAction] = useState<ActionName | null>(null);
  const [halted, setHalted] = useState<number | null>(null);
  const [final, setFinal] = useState<Verdict | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<"1" | "2" | "4">("2");
  const [strict, setStrict] = useState(true);
  const [draft, setDraft] = useState("");
  const [speaker, setSpeaker] = useState<"agent" | "customer">("agent");
  const [thresholds, setThresholds] = useState<Record<string, number>>({});
  const [scenOpen, setScenOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailTab, setDetailTab] = useState<"milestones" | "classifier" | "findings" | "options">("milestones");
  const busy = useRef(false);

  const all = presets.data ? [...presets.data, BLANK] : [BLANK];
  const script = sel ? [...sel.transcript.utterances, ...extra] : [];
  const done = final !== null;

  const policy = useApi(() => api.policy(), []);
  useEffect(() => {
    if (!policy.data) return;
    setThresholds(Object.fromEntries(policy.data.compiled_summary.semantic_labels.map((l) => [l.label, l.effective_threshold])));
  }, [policy.data]);

  useEffect(() => {
    if (!sel && presets.data?.length) pick(presets.data[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presets.data]);

  function resetLocal() {
    setSid(null);
    setFed(0);
    setExtra([]);
    setState(null);
    setViolations([]);
    setAction(null);
    setHalted(null);
    setFinal(null);
    setPlaying(false);
  }

  function pick(p: Preset) {
    if (sid && !final) api.dropSession(sid).catch(() => undefined);
    setSel(p);
    resetLocal();
    setScenOpen(false);
  }

  async function ensureSession(): Promise<string> {
    if (sid) return sid;
    if (!sel) throw new Error("No scenario selected");
    const t = sel.transcript;
    const id = `${t.call_id}-${Date.now().toString(36)}`;
    await api.openSession({ call_id: id, agent_id: t.agent_id, product: t.product, call_type: t.call_type, started_at: t.started_at }, strict);
    setSid(id);
    return id;
  }

  async function feedOne(u: Utterance, lastScripted = false) {
    if (busy.current) return;
    busy.current = true;
    try {
      const id = await ensureSession();
      let d: StreamDecision;
      try {
        d = await api.feed(id, u);
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          setPlaying(false);
          toast(HALTED_409, "error");
          return;
        }
        throw e;
      }
      const a = actionName(d.action);
      if (d.new_violations.length) setViolations((v) => [...v, ...d.new_violations]);
      setAction((cur) => (cur === null || rank(a) > rank(cur) ? a : cur));
      if (d.session_halted) setHalted((h) => h ?? u.idx);
      setFed(u.idx + 1);
      setState(await api.session(id));
      if ((strict && d.session_halted) || lastScripted) await finish(id);
    } catch (e) {
      setPlaying(false);
      reportError(e);
    } finally {
      busy.current = false;
    }
  }

  async function finish(id = sid) {
    if (!id) return;
    setPlaying(false);
    try {
      const v = await api.closeSession(id);
      setFinal(v);
      setViolations(v.violations);
      setAction(actionName(v.action));
    } catch (e) {
      reportError(e, "Could not close the session");
    }
  }

  const next = () =>
    fed < script.length ? void feedOne(script[fed], sel?.key !== "blank" && extra.length === 0 && fed === script.length - 1) : undefined;

  useEffect(() => {
    if (!playing) return;
    if (fed >= script.length || (strict && halted !== null)) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(next, 1400 / Number(speed));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, fed, halted]);

  function addTurn() {
    if (!draft.trim() || !sel) return;
    const last = script[script.length - 1];
    const u: Utterance = { idx: script.length, speaker, text: draft.trim(), t_offset_ms: last ? last.t_offset_ms + 1500 : 0 };
    setExtra((x) => [...x, u]);
    setDraft("");
    void feedOne(u);
  }

  const turns = script.map((u) => {
    const f = state?.turns.find((t) => t.idx === u.idx);
    return { idx: u.idx, speaker: u.speaker, text: f ? f.text_redacted : maskDigits(u.text), f };
  });
  const lastTurn = state?.turns[state.turns.length - 1];
  const canFeed = !!sel && !done && !(strict && halted !== null);
  const scriptDone = fed >= script.length;

  return (
    <>
      {sel ? (
        <Card
          title={sel.title}
          sub={`${fed}/${script.length || "—"} turns${halted !== null ? ` · halted at #${halted}` : ""}`}
          className="live-call"
          actions={
            <>
              {action ? <VerdictBadge action={action} /> : <NeutralBadge>READY</NeutralBadge>}
              <Button size="sm" onClick={() => setScenOpen(true)}>
                Scenarios ({all.length})
              </Button>
              <Button
                size="sm"
                icon={<IconSliders size={13} />}
                onClick={() => {
                  setDetailTab(violations.length ? "findings" : "milestones");
                  setDetailOpen(true);
                }}
              >
                Signals ({violations.length})
              </Button>
              <Button size="sm" icon={<IconStep />} onClick={next} disabled={!canFeed || scriptDone || playing}>
                Step
              </Button>
              {playing ? (
                <Button size="sm" icon={<IconPause />} onClick={() => setPlaying(false)}>
                  Pause
                </Button>
              ) : (
                <Button size="sm" variant="primary" icon={<IconPlay />} onClick={() => setPlaying(true)} disabled={!canFeed || scriptDone}>
                  {fed === 0 ? "Play" : "Resume"}
                </Button>
              )}
              <Button size="sm" variant="ghost" icon={<IconReset />} onClick={() => pick(sel)}>
                Reset
              </Button>
            </>
          }
          footer={
            <div className="row between w-full wrap">
              <span className="ink-3">
                {final ? (
                  <>
                    Ledger <span className="mono">#{final.ledger_seq}</span> · {fmtUs(final.latency_us)} ·{" "}
                    <LinkButton onClick={() => openCall(final.call_id)}>Open trace</LinkButton>
                  </>
                ) : (
                  <>Milestones: {state?.milestones.length ?? 0} · Strict HALT: {strict ? "on" : "off"}</>
                )}
              </span>
              <LinkButton
                onClick={() => {
                  setDetailTab("options");
                  setDetailOpen(true);
                }}
              >
                Playback options
              </LinkButton>
            </div>
          }
        >
          <p className="t-13 ink-2 live-note">{sel.note}</p>
          <div className="live-transcript">
            {turns.length === 0 ? (
              <EmptyState title="No turns yet">Write the first turn below — for example an agent asking for “the six digit code we just sent you”.</EmptyState>
            ) : (
              <Transcript turns={turns} violations={violations} haltedAt={halted} pendingFrom={fed} />
            )}
          </div>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              addTurn();
            }}
          >
            <SegmentedControl
              label="Speaker"
              value={speaker}
              onChange={setSpeaker}
              options={[
                { value: "agent", label: "Agent" },
                { value: "customer", label: "Customer" },
              ]}
            />
            <Input
              className="grow"
              aria-label="Next turn"
              placeholder={!scriptDone ? "Play the script first, then add turns" : done ? "Call ended" : "Type a turn and press Enter"}
              value={draft}
              disabled={!canFeed || !scriptDone}
              onChange={(e) => setDraft(e.target.value)}
            />
            <Button type="submit" disabled={!canFeed || !scriptDone || !draft.trim()}>
              Send
            </Button>
            <Button variant="primary" onClick={() => void finish()} disabled={!sid || done}>
              End call
            </Button>
          </form>
        </Card>
      ) : (
        <Card title="Live call">
          <SkeletonRows rows={2} label="Loading scenario" />
        </Card>
      )}

      {scenOpen && (
        <Drawer
          label="Call scenarios"
          onClose={() => setScenOpen(false)}
          header={
            <div className="stack g-1">
              <span className="micro">Preset scenarios</span>
              <span className="t-16 w-600">Select a call script</span>
            </div>
          }
        >
          {presets.error && <ErrorState title="Scenarios unavailable" detail={presets.error} onRetry={() => void presets.reload()} />}
          {!presets.data && !presets.error && <SkeletonRows rows={2} label="Loading scenarios" />}
          {presets.data && (
            <Card flush>
              <ul className="scenario-list" aria-label="Scenarios">
                {all.map((p) => (
                  <li key={p.key}>
                    <button type="button" className="scenario" aria-current={sel?.key === p.key ? "true" : undefined} onClick={() => pick(p)}>
                      <span className="scenario-title">{p.title.split("(")[0].trim()}</span>
                      <span className="row g-2">
                        {VERDICT_TAGS.includes(p.tag) ? <VerdictBadge action={p.tag} /> : <NeutralBadge>{p.tag}</NeutralBadge>}
                        <span className="t-11 ink-3 trunc">
                          {p.transcript.utterances.length || "—"} turns · {productName(p.transcript.product)}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </Drawer>
      )}

      {detailOpen && (
        <Drawer
          label="Live session signals"
          onClose={() => setDetailOpen(false)}
          header={
            <div className="stack g-1">
              <span className="micro">Session telemetry</span>
              <div className="row g-3">
                <span className="t-16 w-600">{sel?.title}</span>
                {action && <VerdictBadge action={action} />}
              </div>
            </div>
          }
        >
          <SegmentedControl
            label="Session signals"
            value={detailTab}
            onChange={setDetailTab}
            options={[
              { value: "milestones", label: "Milestones" },
              { value: "classifier", label: "Classifier" },
              { value: "findings", label: "Findings", count: violations.length },
              { value: "options", label: "Options" },
            ]}
          />

          <div key={detailTab} className="tab-panel">
            {detailTab === "milestones" && <MilestoneStrip vertical reached={state?.milestones ?? []} trace={state?.fsm_trace ?? []} />}

            {detailTab === "classifier" && (
              <Card title="Classifier on last turn" sub={lastTurn ? `#${lastTurn.idx} · ${lastTurn.speaker}` : undefined}>
                {lastTurn?.tier2_probs ? (
                  <div className="stack g-1">
                    {CLASSIFIER_LABELS.map((l) => (
                      <ProbabilityBar key={l.key} label={l.name} p={lastTurn.tier2_probs?.[l.key]} threshold={thresholds[l.key]} />
                    ))}
                    <span className="t-11 ink-3 mt-2">Tick = policy threshold · ▲ = over threshold</span>
                  </div>
                ) : (
                  <EmptyState title="No audited turns yet">Play or send a turn to inspect classifier probabilities.</EmptyState>
                )}
              </Card>
            )}

            {detailTab === "findings" && (
              <Card title="Violations caught" sub={`${violations.length}`} flush>
                {violations.length ? (
                  <FindingList items={violations} />
                ) : (
                  <EmptyState title={sid ? "No findings so far" : "Session not started"}>Press Play or Step to stream turns.</EmptyState>
                )}
              </Card>
            )}

            {detailTab === "options" && (
              <Card title="Playback & enforcement">
                <div className="stack g-4">
                  <div className="row between">
                    <span className="t-13 ink-2">Playback speed</span>
                    <SegmentedControl
                      label="Playback speed"
                      value={speed}
                      onChange={setSpeed}
                      options={[
                        { value: "1", label: "1×" },
                        { value: "2", label: "2×" },
                        { value: "4", label: "4×" },
                      ]}
                    />
                  </div>
                  <div className="row between">
                    <span className="t-13 ink-2">Hang up immediately on HALT (409)</span>
                    <Toggle checked={strict} disabled={!!sid} onChange={setStrict} label="Strict HALT" />
                  </div>
                </div>
              </Card>
            )}
          </div>
        </Drawer>
      )}
    </>
  );
}
