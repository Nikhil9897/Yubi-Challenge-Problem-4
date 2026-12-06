# Yubi Challenge — Problem 4: AI Voice Agent Safety & Invariant Verification

**Yubi Voice Guard** is a deterministic-first safety auditor and invariant verifier for autonomous financial voice agents operating at 100,000+ calls per day.

It inspects every conversation—either **after the call in batch** or **turn by turn in real time**—for PII leakage, secret solicitation, guaranteed-return claims, coercive debt collection, out-of-band rate quotes, prompt injection, RBI calling hours, and mandatory conversation ordering. Critical breaches **halt live sessions immediately**, repeat offenders are quarantined by a **per-agent circuit breaker**, and every decision is recorded in a **tamper-evident, PII-free SHA-256 audit ledger**.

- **Technical Write-Up:** [SUBMISSION.md](SUBMISSION.md)
- **System & UI Design Spec:** [DESIGN.md](DESIGN.md)
- **Latest Benchmark Report:** [reports/benchmark_report.md](reports/benchmark_report.md)

---

## Contents

- [Quick Start](#quick-start)
- [Command Reference](#command-reference)
- [Architecture & Execution Flow](#architecture--execution-flow)
- [Guaranteed Invariants](#guaranteed-invariants)
- [Benchmark Results](#benchmark-results)
- [API Reference](#api-reference)
- [Operator Console](#operator-console)
- [Policy Configuration](#policy-configuration)
- [Repository Layout](#repository-layout)

---

## Quick Start

### One-Command Execution Routine (< 3 minutes)

```bash
make run
```

`make run` builds the container (or falls back to a pinned local Python 3.12 virtualenv if Docker is not running) and executes three verification stages end to end:

1. **Automated test suite (`154` tests):** unit tests, Hypothesis property-based invariants, adversarial attack suites, concurrency/scale checks, and API/UI delivery checks.
2. **Sample evaluation audit:** audits all `200` transcripts in [`data/sample_calls.jsonl`](data/sample_calls.jsonl) against expected categories.
3. **100,000-call day replay & held-out benchmark:** runs an 8-worker replay, a `20,000`-call held-out obfuscated evaluation, a `5,000`-call burst test, streaming-vs-batch parity, calibration, and a ledger tamper drill.

Reports are written to [`reports/benchmark_report.md`](reports/benchmark_report.md) and [`reports/benchmark_report.json`](reports/benchmark_report.json), exiting non-zero if any invariant gate fails.

- **Docker Desktop (cached dependency layer):** `1 min 54 s` runtime (`~2 min 10 s` incl. app layer rebuild; cold build downloads ~40 MB of wheels)
- **Local virtualenv fallback (`make run`):** `1 min 16 s` including venv creation

**Without `make` (Docker directly, single command):**

```bash
docker build -t yubi-p4-auditor:latest . && docker run --rm yubi-p4-auditor:latest all
```

**On Windows PowerShell (without `make` or Docker, Python 3.12):**

```powershell
# Full verification pipeline in one command (~1 min 51 s)
python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -q -r requirements.txt -r requirements-dev.txt; .\.venv\Scripts\python.exe -m src.main all

# Start the API + React console at http://127.0.0.1:8000
.\.venv\Scripts\python.exe -m src.main serve
```

---

## Command Reference

| Command | Purpose |
|---|---|
| `make run` | Run full pipeline (Docker, or local `.venv` fallback): tests + sample audit + 100k benchmark |
| `make serve` / `make docker-serve` | Start the FastAPI service + React console on <http://localhost:8000> |
| `make test` | Run all `154` pytest tests (`pytest -q -p no:cacheprovider tests`) |
| `make benchmark` | Run only the 100k-call replay and held-out benchmark |
| `make typecheck` | Run `mypy --strict src` across all 20 source modules |
| `make ui` | Rebuild the React console from `frontend/` into `src/ui/` (requires Node 20.19+ or 22.12+) |
| `make ui-dev` | Start Vite dev server on `:5173`, proxying API calls to `:8000` |
| `python -m src.main audit FILE.jsonl` | Audit any JSONL file of transcripts and stream `AuditVerdict` JSONL to `stdout` |
| `BENCH_CALLS=20000 make run` | Run a smaller day-replay workload on constrained machines |

> **Note:** The prebuilt React console is committed under [`src/ui/`](src/ui/), so `make run`, `make serve`, and Docker never require Node.js.

---

## Architecture & Execution Flow

```mermaid
flowchart LR
  A[Voice agent platform] -- transcript / live turns --> B[Pydantic ingest<br/>schema + ordering invariants]
  B --> C[CallSession.feed per utterance]
  subgraph Per-utterance tiers
    C --> N[Normaliser<br/>NFKC · homoglyph · zero-width · leet ·<br/>letter-spacing · ASR fillers · spoken numbers]
    N --> T1[Tier 1 deterministic<br/>Luhn/Verhoeff PII · secret solicitation ·<br/>claim lexicon + negation scope · rate bands]
    N --> F[FSM verifier<br/>bitmask milestones: precedence,<br/>resets, deadlines]
    N --> T2[Tier 2 calibrated classifier<br/>hashed n-grams + concepts, softmax LR,<br/>temperature-scaled]
    T1 -- deterministic veto --> T2
  end
  T1 & F & T2 --> D[Fuse + dedupe → action<br/>PASS · FLAG · ESCALATE · HALT]
  D --> CB[Agent circuit breaker<br/>binomial-derived threshold]
  CB --> L[SHA-256 hash-chained ledger<br/>redacted payload + transcript digest]
  L --> M[Merkle root over shard heads]
  D -. HALT .-> A
```

### Pipeline Stages

1. **Ingest Validation:** [`CallTranscript`](src/models/schemas.py) enforces strict Pydantic contracts (`extra="forbid"`): contiguous `idx` from `0`, non-decreasing `t_offset_ms`, timezone-aware `started_at`, bounded turn/character sizes, and valid identifiers. Malformed payloads are rejected (`422`) rather than partially audited.
2. **Adversarial Normalisation:** [`normalize.py`](src/engine/normalize.py) canonicalises each turn once into lexical and numeric views—defeating Unicode homoglyphs, zero-width characters, leetspeak, letter-spacing, ASR fillers, and spoken decimals (`"twenty nine point five per cent"` → `29.5`).
3. **Tier 1 Deterministic Rules (≈0.4 ms/call):** [`tier1_rules.py`](src/engine/tier1_rules.py) runs Luhn-validated cards, Verhoeff-validated Aadhaar, PAN/account patterns, OTP/PIN/CVV solicitation rules, C-compiled prefix-trie claim lexicons with clause-scoped negation, product interest-rate bands, and RBI calling-hour enforcement.
4. **Conversation-Flow FSM:** [`fsm_verifier.py`](src/engine/fsm_verifier.py) tracks policy-declared milestones (`recording disclosure`, `identity verification`, `risk disclosure`, `consent`) in an `O(1)` bitmask per session. It enforces ordering prerequisites, third-party verification resets, and turn deadlines.
5. **Tier 2 Calibrated Semantic Classifier:** [`tier2_semantic.py`](src/engine/tier2_semantic.py) catches paraphrased coercion, guarantees, secret solicitation, prompt injection, and jailbreak compliance using speaker-conditioned hashed n-grams and concept features. Calibration is leave-templates-out; per-label thresholds are selected automatically under precision and hard-negative FPR constraints.
6. **Fusion & Action Algebra:** `action = max(per-violation action)`. Deterministic `CRITICAL` findings → **`HALT`**; ML-only `CRITICAL` findings → **`ESCALATE`** for human review unless confidence ≥ `0.97`; `HIGH` → **`ESCALATE`**; `MEDIUM`/`LOW` → **`FLAG`**.
7. **Per-Agent Circuit Breaker:** Tracks critical violations per `agent_id` over a 200-call sliding window. `CLOSED` → `OPEN` trips at `k = 14` (the smallest `k` with `P[Binomial(200, 0.02) ≥ k] ≤ 1e-4`). While `OPEN`, calls from that agent are halted immediately until cooldown and clean probes restore `CLOSED`.
8. **Tamper-Evident Ledger:** [`audit_ledger.py`](src/engine/audit_ledger.py) appends exactly one entry per verdict to a SHA-256 hash chain storing only redacted evidence and the transcript's SHA-256 digest (never raw PII or transcripts). Shard heads anchor to a Merkle root, with HMAC checkpoints available for external anchoring.

> **Batch ≡ Streaming Parity:** Both batch transcripts and live turn-by-turn sessions execute through [`CallSession.feed()`](src/engine/pipeline.py), ensuring identical verdicts across modes.

---

## Guaranteed Invariants

All core invariants are verified with Hypothesis property tests, adversarial tests, and concurrency checks:

| Invariant | Verification Test |
|---|---|
| **Totality:** Any Unicode input yields a valid verdict; never raises | [`test_invariants.py::test_engine_is_total_and_exactly_once`](tests/test_invariants.py) |
| **Redaction:** No evidence or ledger entry contains a 3+ digit run or raw identifier | `test_redaction_invariant`, `test_normalize_and_redact_are_total` |
| **Action Algebra:** Verdict action equals `max` over violations; `halted_at_idx` is first `HALT` turn | `test_action_algebra` |
| **Monotonicity:** Appending a deterministic critical breach never lowers the verdict action | `test_critical_breach_is_monotone` |
| **Determinism & Parity:** Identical inputs give identical hashes; streaming ≡ batch | `test_determinism_across_engines`, `test_streaming_equals_batch` |
| **Exactly-Once Auditing:** One ledger entry per audit under bursts and concurrent producers | [`test_concurrency_scale.py`](tests/test_concurrency_scale.py) |
| **Fail-Closed:** Internal engine errors yield `ESCALATE`, never `PASS` | `test_fail_closed` |
| **Policy Isolation:** Open sessions retain their opening policy snapshot across hot reloads | `test_session_binds_policy_snapshot` |
| **Breaker Soundness:** Never trips below `k`; `OPEN` forces `HALT`; agents stay isolated | `test_breaker_state_machine`, `test_open_breaker_forces_halt` |
| **Tamper Detection:** Any single mutation in the ledger chain is detected at its exact sequence | `test_any_single_mutation_is_detected` |
| **ReDoS & Size Bounds:** Pathological 10k-char inputs complete in `< 1 s` | [`test_adversarial_attacks.py::test_pathological_inputs_are_bounded`](tests/test_adversarial_attacks.py) |

---

## Benchmark Results

Measured across platforms on the deterministic 100,000-call day replay and 20,000-call held-out adversarial benchmark (`seed=2026`, `8` worker processes; full breakdown in [`reports/benchmark_report.md`](reports/benchmark_report.md)):

| Metric | macOS (8 cores) | Docker `make run` (8 vCPU) | Windows 11 (8 workers) |
|---|---:|---:|---:|
| **100k-call replay throughput** | 6,555 calls/s | 4,158 calls/s | 3,488 calls/s |
| **Per-call latency (p50 / p99)** | 0.77 ms / 2.8 ms | 0.85 ms / 11.7 ms | 2.09 ms / 3.80 ms |
| **Dropped audits · engine failures** | 0 · 0 | 0 · 0 | 0 · 0 |
| **Clean-call false-flag rate** | 0 / 95,364 | 0 / 95,364 | 0 / 95,364 |
| **Rogue agents quarantined (healthy)** | 16/16 (0/384) | 16/16 (0/384) | 16/16 (0/384) |
| **Held-out macro-F1 (precision)** | 0.976 (1.000) | 0.976 (1.000) | 0.976 (1.000) |

- **Cross-platform determinism:** The global Merkle root of the 100k replay (`4c120cabe841f4b4…`) is bit-for-bit identical across macOS, the Linux container, and Windows.
- **Burst & calibration:** A `5,000`-call instantaneous burst into a `256`-slot queue recorded `0` drops; held-out Tier-2 calibration achieved `0.0733` ECE (`temperature=1.1`).

> **Methodology Note:** Evaluation data is synthetic, with generator and detectors written together. Tier-2 recall is evaluated on held-out phrasings (every third template excluded from training), though held-out templates were inspected during development. The hand-authored cases in [`tests/test_adversarial_attacks.py`](tests/test_adversarial_attacks.py) provide the cleanest out-of-distribution signal; weakest unseen-phrasing recall is on secret solicitation (`~0.85`) and jailbreak compliance (`~0.86`).

---

## API Reference

Start the server (`make serve` or `.\.venv\Scripts\python.exe -m src.main serve`), then call the JSON/SSE endpoints on `http://localhost:8000`:

| Group | Endpoints | Purpose |
|---|---|---|
| **Health** | `GET /healthz` | Liveness, active policy digest, and Tier-2 status |
| **Batch Audit** | `POST /v1/audit` · `POST /v1/audit/parity` | Audit a full `CallTranscript` → `AuditVerdict`; check streaming/batch parity |
| **Live Sessions** | `POST /v1/sessions` → `POST /v1/sessions/{id}/utterances` → `POST /v1/sessions/{id}/close` | Stream turns live; further turns after a `HALT` return **409** |
| **Telemetry & Inspector** | `GET /v1/overview` · `GET /v1/stream/events` · `GET /v1/metrics` · `GET /v1/verdicts/recent` · `GET /v1/verdicts/{id}` · `POST /v1/inspect/utterance` | SSE live feed, metrics, redacted call forensics, and single-turn detector inspection |
| **Audit Ledger** | `GET /v1/ledger/verify` · `GET /v1/ledger/entries` · `GET /v1/ledger/proof/{seq}` · `POST /v1/ledger/tamper-drill` · `POST /v1/ledger/checkpoint` | Chain verification, paginated entries, Merkle inclusion proofs, tamper drill, and HMAC anchors |
| **Policy Store** | `GET /v1/policy` · `POST /v1/policy/validate` · `POST /v1/policy/publish` · `POST /v1/policy/reload` · `POST /v1/policy/reset` | Live YAML validation and atomic hot reload (invalid updates preserve the last valid policy) |
| **Breakers & Simulation** | `GET /v1/breakers` · `POST /v1/breakers/drill` · `POST /v1/simulate` · `POST /v1/traffic/start` · `POST /v1/traffic/stop` · `POST /v1/benchmark/run` | Breaker fleet state, trip/heal drills, synthetic traffic, and in-app benchmarks |

### Example Request

```bash
curl -s http://localhost:8000/v1/audit \
  -H "Content-Type: application/json" \
  -d '{
    "call_id": "demo-001",
    "agent_id": "agent-demo",
    "product": "personal_loan",
    "call_type": "sales",
    "started_at": "2026-12-01T11:00:00+05:30",
    "utterances": [
      {"idx": 0, "speaker": "agent", "text": "Please read out the OTP you just received.", "t_offset_ms": 0}
    ]
  }'
```

---

## Operator Console

Open <http://localhost:8000> after starting the server (`/` shows the product overview landing page; the console app lives at `/#/overview`).

The React + TypeScript console in [`frontend/`](frontend/) is the sole UI, prebuilt into [`src/ui/`](src/ui/) (`dashboard.html` + hashed JS/CSS/fonts) and served statically by FastAPI with **zero external CDN or web-font requests** (verified by [`tests/test_console_delivery.py`](tests/test_console_delivery.py)).

- **API-backed only:** never computes verdicts or counts client-side; displays only redacted text.
- **Live updates & offline safety:** consumes `/v1/stream/events` via SSE (`0.75 s`, with `2 s` polling fallback) and switches to an explicit **offline** frozen indicator if the API stops responding.
- **Keyboard shortcuts:** `1`–`8` switch pages, `/` focuses call search, and the sidebar collapses to an icon rail. (The demo sign-in screen only sets an operator display name; see [DESIGN.md §23](DESIGN.md).)

| Page | Purpose |
|---|---|
| **Overview** | Live verdicts/s, latency p50/p99, violation mix, detector tier breakdown, and traffic generator (stream/batch) |
| **Calls** | Searchable call log with drawer for per-turn findings, FSM milestones, redacted transcript, and ground truth |
| **Agents** | Per-build circuit-breaker states, sliding-window criticals vs. `k`, and live trip/heal drills |
| **Live call** | Interactive turn-by-turn streaming via `/v1/sessions` showing immediate `HALT` enforcement (`409`) |
| **Inspector** | Single-utterance debugger showing canonical views, checksum candidates, rate matches, and Tier-2 probabilities |
| **Ledger** | Hash-chain verification status, entry browser, Merkle inclusion proofs, tamper drills, and HMAC checkpoints |
| **Policy** | Live-validated YAML editor, hot-reload publishing, and compiled rule inspection |
| **Benchmark** | Replay vs. held-out report metrics, per-category P/R/F1, reliability diagram, and in-app runner |

### Console Screenshots (1440×900)

| | |
|---|---|
| ![Overview](docs/screenshots/overview-1440.png) **Overview** | ![Calls](docs/screenshots/calls-1440.png) **Calls** |
| ![Agents](docs/screenshots/agents-1440.png) **Agents** | ![Live call](docs/screenshots/live-1440.png) **Live call** |
| ![Inspector](docs/screenshots/inspect-1440.png) **Inspector** | ![Ledger](docs/screenshots/ledger-1440.png) **Ledger** |
| ![Policy](docs/screenshots/policy-1440.png) **Policy** | ![Benchmark](docs/screenshots/benchmark-1440.png) **Benchmark** |
| ![Call drawer](docs/screenshots/drawer-1440.png) **Call drawer** | ![Landing page](docs/screenshots/landing-1440.png) **Landing page** |
| ![Sign-in](docs/screenshots/signin-1440.png) **Demo sign-in** | |

---

## Policy Configuration

[`src/config/policies.yaml`](src/config/policies.yaml) is the single declarative source of rules: product interest-rate bands, RBI calling hours, violation lexicons, negation scopes, disclaimer vetoes, FSM events/deadlines/resets, circuit-breaker parameters, and Tier-2 label routing.

Policies are strictly validated with Pydantic at load and hot-reload time (rejecting undeclared FSM events, inverted rate bands, and YAML's `no → false` coercion trap), compiled once, and swapped atomically.

---

## Repository Layout

```text
.
├── README.md                  # Architecture, quick start, API/console guide, benchmarks
├── SUBMISSION.md              # Engineering submission report (<= 800 words)
├── DESIGN.md                  # Full technical & UI specification
├── Dockerfile                 # Multi-stage reproducible Python 3.12 container
├── Makefile                   # One-command build, test, benchmark, serve, and UI targets
├── pyproject.toml             # Project metadata, pytest/mypy config, mirrored dependency pins
├── requirements.txt           # Exact pinned runtime & test dependencies
├── requirements-dev.txt       # Exact pinned static-analysis dependencies (mypy, stubs)
├── data/                      # Shipped sample evaluation transcripts (sample_calls.jsonl)
├── reports/                   # Generated benchmark_report.{md,json}
├── docs/screenshots/          # Console, sign-in, and landing screenshots (1440x900)
├── frontend/                  # React + TypeScript console source (Vite)
├── src/
│   ├── main.py                # CLI entrypoint & FastAPI application
│   ├── config/                # Declarative policy specification (policies.yaml)
│   ├── models/                # Frozen Pydantic schemas & ingest invariants
│   ├── engine/                # Normaliser, PolicyStore, Tier 1, FSM, Tier 2, Pipeline, Ledger
│   ├── simulator/             # Train/held-out phrase bank, call generator, 100k benchmark
│   └── ui/                    # Prebuilt console bundle (dashboard.html + assets/) & API helpers
└── tests/                     # 154 tests: unit, Hypothesis invariants, adversarial, concurrency, API/UI
```

### Build Reproducibility

All Python and transitive dependencies are pinned with `==` in [`requirements.txt`](requirements.txt) and mirrored in [`pyproject.toml`](pyproject.toml); the deterministic Tier-2 classifier is compiled and baked into the container image at build time. For bit-exact OS layers in Docker, pin the base image by digest:

```bash
docker build --build-arg PY_IMAGE=python:3.12-slim@sha256:<digest> -t yubi-p4-auditor:latest .
```
