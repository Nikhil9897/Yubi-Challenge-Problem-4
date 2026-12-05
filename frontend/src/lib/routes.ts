/** `home` is the landing page, `login` the demo sign-in; the other eight are console pages. */
export type Route = "home" | "login" | "overview" | "calls" | "agents" | "live" | "inspect" | "ledger" | "policy" | "benchmark";

export interface RouteInfo {
  id: Route;
  label: string;
  title: string;
  soft: string;
  description: string;
}

export const NAV: { group: string; items: RouteInfo[] }[] = [
  {
    group: "Monitor",
    items: [
      { id: "overview", label: "Overview", title: "Live traffic.", soft: "Audited in real time.", description: "Throughput, halts, and latency across every active build." },
      { id: "calls", label: "Calls", title: "Audited calls.", soft: "Redacted transcripts only.", description: "Newest verdicts first. Open any row for its full trace." },
      { id: "agents", label: "Agents", title: "Agent breakers.", soft: "Quarantine across builds.", description: "Open breakers force every call from that build to HALT." },
    ],
  },
  {
    group: "Investigate",
    items: [
      { id: "live", label: "Live call", title: "Live call.", soft: "Turn-by-turn enforcement.", description: "Stream turns and inspect verdicts as each utterance arrives." },
      { id: "inspect", label: "Inspector", title: "Inspector.", soft: "Every detector in isolation.", description: "Test one utterance without writing to the ledger." },
      { id: "ledger", label: "Ledger", title: "Audit ledger.", soft: "Hash-chained, PII-free proof.", description: "Tamper-evident verdict log with Merkle inclusion proofs." },
    ],
  },
  {
    group: "Configure",
    items: [
      { id: "policy", label: "Policy", title: "Policy rules.", soft: "Validated and hot reloaded.", description: "Declarative bands, thresholds, and flow rules from policies.yaml." },
      { id: "benchmark", label: "Benchmark", title: "Benchmark.", soft: "100k-call replay & held-out eval.", description: "Latency, accuracy, and invariant gates from the latest run." },
    ],
  },
];

/** Console pages only, in sidebar order (keys 1–8). */
export const ROUTES: RouteInfo[] = NAV.flatMap((g) => g.items);

/** An empty or unknown hash is the landing page. */
export function readRoute(): Route {
  const h = window.location.hash.replace(/^#\/?/, "").split(/[?/]/)[0] as Route;
  if (h === "login") return "login";
  return ROUTES.some((r) => r.id === h) ? h : "home";
}

export const hashFor = (r: Route) => (r === "home" ? "#/" : `#/${r}`);

/** The sidebar group a console page belongs to ("Monitor", …). */
export const groupOf = (r: Route) => NAV.find((g) => g.items.some((i) => i.id === r))?.group;

export const go = (r: Route) => {
  window.location.hash = hashFor(r).slice(1);
};
