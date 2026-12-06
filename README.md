<div align="center">

# 🛡️ Yubi Voice Guard
### Problem 4 — AI Voice Agent Safety & Invariant Verification

**Deterministic-first safety auditor, live call circuit breaker, and tamper-evident audit ledger for autonomous financial voice agents at 100,000+ calls/day.**

<p>
  <img src="https://img.shields.io/badge/Yubi%20Challenge-Problem%204-2b4f8c?style=for-the-badge" alt="Yubi Challenge Problem 4" />
  <img src="https://img.shields.io/badge/Python-3.12-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python 3.12" />
  <img src="https://img.shields.io/badge/FastAPI-0.165-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI" />
  <img src="https://img.shields.io/badge/React%2019-TypeScript-1a1a17?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19 + TypeScript" />
  <img src="https://img.shields.io/badge/Docker-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker Ready" />
</p>

<p>
  <img src="https://img.shields.io/badge/Tests-154%20Passed-0aac23?style=flat-square" alt="154 Tests Passing" />
  <img src="https://img.shields.io/badge/Clean%20Call%20FPR-0%20%2F%2095%2C364-0b6b1c?style=flat-square" alt="Zero False Flags" />
  <img src="https://img.shields.io/badge/Held--Out%20Macro--F1-0.9762-1e6b7b?style=flat-square" alt="Held-Out Macro-F1 0.9762" />
  <img src="https://img.shields.io/badge/mypy---strict%20clean-2b4f8c?style=flat-square" alt="mypy strict clean" />
  <img src="https://img.shields.io/badge/Merkle%20Root-Bit--Exact%20Cross--Platform-4f4d47?style=flat-square" alt="Bit-exact Merkle Root" />
</p>

[📄 Submission Write-Up](SUBMISSION.md) · [📐 Design Spec](DESIGN.md) · [📊 Benchmark Report](reports/benchmark_report.md)

</div>

---

**Yubi Voice Guard** inspects every financial voice call—either **in batch** or **turn by turn in real time**—for PII leakage, OTP/PIN/CVV solicitation, guaranteed-return claims, coercive debt collection, out-of-band rate quotes, prompt injection, RBI calling hours, and mandatory disclosure-to-consent ordering. Critical breaches return 🔴 **`HALT`** mid-call, repeat offenders trip a **per-agent circuit breaker**, and every decision is sealed in a **SHA-256 hash-chained, PII-free ledger**.

> [!IMPORTANT]
> **Strict Privacy & Invariant Guarantee:** Raw transcripts and 3+ digit identifiers are **never** written to the ledger or returned by any API endpoint. Every evidence string passes through `redact()`, and the ledger stores only redacted payloads plus the transcript's SHA-256 digest.

---

## 📑 Contents

- [⚡ Quick Start](#-quick-start)
- [🛠️ Command Reference](#️-command-reference)
- [🏗️ Architecture & Execution Flow](#️-architecture--execution-flow)
- [🛡️ Guaranteed System Invariants](#️-guaranteed-system-invariants)
- [📊 Benchmark Results](#-benchmark-results)
- [🔌 API Reference](#-api-reference)
- [🖥️ Operator Console & Screenshots](#️-operator-console--screenshots)
- [📜 Policy Configuration](#-policy-configuration)
- [📁 Repository Layout](#-repository-layout)

---

## ⚡ Quick Start

### One-Command Execution Routine (< 3 minutes)

```bash
make run
```

`make run` builds the container (or falls back to a pinned local Python 3.12 virtualenv if Docker is not running) and executes all three verification stages end to end:

1. **Automated test suite (`154` tests):** unit tests, Hypothesis property-based invariants, adversarial attacks, concurrency/scale checks, and API/UI delivery checks.
2. **Sample evaluation audit:** audits all `200` transcripts in [`data/sample_calls.jsonl`](data/sample_calls.jsonl) against expected labels.
3. **100,000-call day replay & held-out benchmark:** runs an 8-worker replay, a `20,000`-call held-out obfuscated evaluation, a `5,000`-call burst test, streaming-vs-batch parity, calibration, and a ledger tamper drill.

Reports are written to [`reports/benchmark_report.md`](reports/benchmark_report.md) and [`reports/benchmark_report.json`](reports/benchmark_report.json), exiting non-zero if any invariant gate fails.

> [!TIP]
> **Verified End-to-End Runtimes (All 7 Invariant Gates `PASS`):**
> - **Docker Desktop (cached dependency layer):** `1 min 54 s` (`114.4 s`; cold build downloads ~40 MB of wheels)
> - **Local Python 3.12 virtualenv (`make run` / Windows CLI):** `1 min 16 s` (POSIX) · **`1 min 51 s`** (`111 s`, Windows 11)

**Without `make` (Docker directly, single command):**

```bash
docker build -t yubi-p4-auditor:latest . && docker run --rm yubi-p4-auditor:latest all
```

**On Windows PowerShell (without `make` or Docker, Python 3.12):**

```powershell
# Full verification pipeline in one command (~1 min 51 s)
python -m venv .venv; .\.venv\Scripts\python.exe -m pip install -q -r requirements.txt -r requirements-dev.txt; .\.venv\Scripts\python.exe -m src.main all

# Start the FastAPI service + React console at http://127.0.0.1:8000
.\.venv\Scripts\python.exe -m src.main serve
```

---

## 🛠️ Command Reference

| Command | Tag | Purpose |
|---|---|---|
| `make run` | `ALL-IN-ONE` | Build & run full pipeline (Docker, or `.venv` fallback): tests + sample audit + 100k benchmark |
| `make serve` / `make docker-serve` | `SERVER` | Start the FastAPI service + React console on <http://localhost:8000> |
| `make test` | `TESTS` | Run all `154` pytest tests (`pytest -q -p no:cacheprovider tests`) |
| `make benchmark` | `BENCH` | Run only the 100k-call replay and held-out benchmark |
| `make typecheck` | `TYPES` | Run `mypy --strict src` across all 20 source modules |
| `make ui` | `BUILD UI` | Rebuild the React console from `frontend/` into `src/ui/` (needs Node 20.19+ or 22.12+) |
| `make ui-dev` | `DEV UI` | Start Vite dev server on `:5173`, proxying API calls to `:8000` |
| `python -m src.main audit FILE.jsonl` | `BATCH CLI` | Audit any JSONL file of transcripts and stream `AuditVerdict` JSONL to `stdout` |
| `BENCH_CALLS=20000 make run` | `FAST RUN` | Run a smaller day-replay workload on constrained machines |

> [!NOTE]
> The production React bundle is committed under [`src/ui/`](src/ui/), so `make run`, `make serve`, and Docker never require Node.js at runtime.

---

## 🏗️ Architecture & Execution Flow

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

### Seven-Layer Pipeline

1. **Ingest Validation:** [`CallTranscript`](src/models/schemas.py) enforces strict Pydantic contracts (`extra="forbid"`): contiguous `idx` from `0`, non-decreasing `t_offset_ms`, timezone-aware `started_at`, bounded lengths, and valid IDs. Invalid inputs fail with `422`.
2. **Adversarial Normalisation:** [`normalize.py`](src/engine/normalize.py) canonicalises each turn once into lexical and numeric views—folding Unicode homoglyphs, zero-width characters, leetspeak, letter-spacing, ASR fillers, and spoken decimals (`"twenty nine point five per cent"` → `29.5`).
3. **Tier 1 Deterministic Rules (≈0.4 ms/call):** [`tier1_rules.py`](src/engine/tier1_rules.py) runs Luhn-validated cards, Verhoeff-validated Aadhaar, PAN/account rules, OTP/PIN/CVV solicitation detectors, C-compiled prefix-trie lexicons with clause-scoped negation, product rate bands, and RBI calling-hour enforcement.
4. **Conversation-Flow FSM:** [`fsm_verifier.py`](src/engine/fsm_verifier.py) tracks policy milestones (`recording disclosure`, `identity verification`, `risk disclosure`, `consent`) in an `O(1)` bitmask per session, enforcing prerequisites, third-party resets, and turn deadlines.
5. **Tier 2 Calibrated Semantic Classifier:** [`tier2_semantic.py`](src/engine/tier2_semantic.py) catches paraphrased coercion, guarantees, secret solicitation, prompt injection, and jailbreak compliance via speaker-conditioned hashed n-grams and concept features. Calibration is leave-templates-out; thresholds are auto-tuned under precision and hard-negative FPR constraints.
6. **Fusion & Verdict Algebra:** `action = max(per-violation action)`.
   - 🔴 **`HALT`** — Deterministic `CRITICAL` breaches (or ML `CRITICAL` with `p ≥ 0.97`)
   - 🟠 **`ESCALATE`** — ML-only `CRITICAL` (`p < 0.97`), `HIGH` findings, or fail-closed internal errors
   - 🟡 **`FLAG`** — `MEDIUM` / `LOW` findings
   - 🟢 **`PASS`** — Clean call
7. **Per-Agent Circuit Breaker & Tamper-Evident Ledger:** Per-`agent_id` sliding 200-call breaker trips `CLOSED` → `OPEN` at `k = 14` (`P[Binomial(200, 0.02) ≥ k] ≤ 1e-4`), forcing `HALT` while quarantined. [`audit_ledger.py`](src/engine/audit_ledger.py) appends one entry per verdict into a SHA-256 hash chain anchored by a Merkle root and optional HMAC checkpoints.

> [!TIP]
> **Batch ≡ Streaming Parity:** Both batch transcripts and live turn-by-turn sessions execute through [`CallSession.feed()`](src/engine/pipeline.py), guaranteeing identical verdicts across modes.

---

## 🛡️ Guaranteed System Invariants

All core invariants are proven via Hypothesis property tests, adversarial inputs, and concurrency tests:

| Invariant | Status | Verification Test |
|---|---|---|
| **Totality:** Any Unicode input yields a valid verdict; never raises | `PROVEN` | [`test_invariants.py::test_engine_is_total_and_exactly_once`](tests/test_invariants.py) |
| **Redaction:** No evidence or ledger entry contains 3+ digits or raw IDs | `PROVEN` | `test_redaction_invariant`, `test_normalize_and_redact_are_total` |
| **Action Algebra:** Verdict action equals `max`; `halted_at_idx` is first `HALT` turn | `PROVEN` | `test_action_algebra` |
| **Monotonicity:** Adding a deterministic critical breach never lowers action | `PROVEN` | `test_critical_breach_is_monotone` |
| **Determinism & Parity:** Identical inputs give identical hashes; streaming ≡ batch | `PROVEN` | `test_determinism_across_engines`, `test_streaming_equals_batch` |
| **Exactly-Once Auditing:** One ledger entry per audit under bursts & concurrency | `PROVEN` | [`test_concurrency_scale.py`](tests/test_concurrency_scale.py) |
| **Fail-Closed:** Internal engine errors yield `ESCALATE`, never `PASS` | `PROVEN` | `test_fail_closed` |
| **Policy Isolation:** Open sessions keep their opening snapshot across hot reloads | `PROVEN` | `test_session_binds_policy_snapshot` |
| **Breaker Soundness:** Never trips below `k`; `OPEN` forces `HALT`; agents isolated | `PROVEN` | `test_breaker_state_machine`, `test_open_breaker_forces_halt` |
| **Tamper Detection:** Any single ledger mutation is detected at that exact sequence | `PROVEN` | `test_any_single_mutation_is_detected` |
| **ReDoS & Size Bounds:** Pathological 10k-char inputs complete in `< 1 s` | `PROVEN` | [`test_adversarial_attacks.py::test_pathological_inputs_are_bounded`](tests/test_adversarial_attacks.py) |

---

## 📊 Benchmark Results

Measured across platforms on the deterministic **100,000-call day replay** and **20,000-call held-out adversarial benchmark** (`seed=2026`, `8` worker processes; full breakdown in [`reports/benchmark_report.md`](reports/benchmark_report.md)):

| Metric | macOS (8 cores) | Docker `make run` (8 vCPU) | Windows 11 (8 workers) |
|---|---:|---:|---:|
| **100k-call replay throughput** | 6,555 calls/s | 4,158 calls/s | 3,488 calls/s |
| **Per-call latency (p50 / p99)** | 0.77 ms / 2.8 ms | 0.85 ms / 11.7 ms | 2.09 ms / 3.80 ms |
| **Dropped audits · engine failures** | 0 · 0 | 0 · 0 | 0 · 0 |
| **Clean-call false-flag rate** | 0 / 95,364 | 0 / 95,364 | 0 / 95,364 |
| **Rogue agents quarantined (healthy)** | 16/16 (0/384) | 16/16 (0/384) | 16/16 (0/384) |
| **Held-out macro-F1 (precision)** | 0.976 (1.000) | 0.976 (1.000) | 0.976 (1.000) |

- **Cross-platform determinism:** The global Merkle root (`4c120cabe841f4b4…`) is **bit-for-bit identical** across macOS, the Linux container, and Windows.
- **Burst & calibration:** A `5,000`-call instantaneous burst into a `256`-slot queue recorded `0` drops; held-out Tier-2 calibration achieved `0.0733` ECE (`temperature=1.1`).

> [!WARNING]
> **How to read these numbers:** Evaluation data is synthetic, with generator and detectors authored together. Tier-2 recall is measured on held-out phrasings (every third template excluded from training), though held-out templates were inspected during development. Hand-authored cases in [`tests/test_adversarial_attacks.py`](tests/test_adversarial_attacks.py) give the cleanest out-of-distribution signal; weakest unseen-phrasing recall is on secret solicitation (`~0.85`) and jailbreak compliance (`~0.86`).

---

## 🔌 API Reference

Start the server (`make serve` or `.\.venv\Scripts\python.exe -m src.main serve`), then interact via `http://localhost:8000` (OpenAPI docs at `/docs`):

| Category | Endpoints | Purpose |
|---|---|---|
| 🩺 **Health** | `GET /healthz` | Liveness, active policy digest, and Tier-2 status |
| ⚡ **Batch Audit** | `POST /v1/audit` · `POST /v1/audit/parity` | Audit a full `CallTranscript` → `AuditVerdict`; check streaming/batch parity |
| 🎙️ **Live Sessions** | `POST /v1/sessions` → `POST /v1/sessions/{id}/utterances` → `POST /v1/sessions/{id}/close` | Stream turns live; further turns after a `HALT` return **409** |
| 🔍 **Telemetry & Inspector** | `GET /v1/overview` · `GET /v1/stream/events` · `GET /v1/metrics` · `GET /v1/verdicts/recent` · `GET /v1/verdicts/{id}` · `POST /v1/inspect/utterance` | SSE live feed, metrics, redacted call forensics, and single-turn inspection |
| 🔗 **Audit Ledger** | `GET /v1/ledger/verify` · `GET /v1/ledger/entries` · `GET /v1/ledger/proof/{seq}` · `POST /v1/ledger/tamper-drill` · `POST /v1/ledger/checkpoint` | Chain verification, entries, Merkle inclusion proofs, tamper drill, and HMAC anchors |
| 📜 **Policy Store** | `GET /v1/policy` · `POST /v1/policy/validate` · `POST /v1/policy/publish` · `POST /v1/policy/reload` · `POST /v1/policy/reset` | Live YAML validation and atomic hot reload (invalid updates keep last valid policy) |
| 🚦 **Breakers & Benchmarks** | `GET /v1/breakers` · `POST /v1/breakers/drill` · `POST /v1/simulate` · `POST /v1/traffic/start` · `POST /v1/traffic/stop` · `POST /v1/benchmark/run` | Breaker fleet state, trip/heal drills, synthetic traffic, and in-app benchmarks |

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

## 🖥️ Operator Console & Screenshots

Open <http://localhost:8000> after starting the server (`/` presents the interactive landing page; the console lives at `/#/overview`).

The React + TypeScript console in [`frontend/`](frontend/) shares the warm paper (`#f4f3ee`), ink-black (`#1a1a17`), and navy (`#2b4f8c`) aesthetic of the landing page, built into [`src/ui/`](src/ui/) with **zero external CDN or web-font requests** (enforced by [`tests/test_console_delivery.py`](tests/test_console_delivery.py)).

- **Minimal & Focused:** At most 3 KPIs and one focal workspace per page, with secondary tools organized into tabs and slide-over drawers.
- **Slim Collapsible Rail:** Subtle active indicator, pulsing live stream dot, and a floating **Hashes** popover (`Policy`, `Ledger head`, `Merkle root`).
- **Live & Offline-Safe:** Streams updates over SSE (`/v1/stream/events`, `0.75 s`), animates live numbers/charts smoothly, and switches to an explicit **offline** frozen state if the API stops responding.
- **Keyboard Shortcuts:** `1`–`8` switch pages and `/` focuses call search. Demo sign-in sets your local display name and optional avatar (`localStorage` only; see [DESIGN.md §23](DESIGN.md)).

### Console & Landing Page Gallery

| Console — Overview (Verdicts) | Console — Overview (Latency) |
|---|---|
| ![Overview Verdicts](docs/screenshots/overview-verdicts.png) | ![Overview Latency](docs/screenshots/overview-latency.png) |

| Console — Agent Breakers | Console — Utterance Inspector |
|---|---|
| ![Agents](docs/screenshots/agents.png) | ![Inspector](docs/screenshots/inspector.png) |

| Website — Landing Hero | Website — 7-Layer Architecture |
|---|---|
| ![Landing Hero](docs/screenshots/landing-hero.png) | ![Landing Architecture](docs/screenshots/landing-architecture.png) |

| Website — Policy Lifecycle | Operator Demo Sign-In |
|---|---|
| ![Landing Policy](docs/screenshots/landing-policy.png) | ![Sign-In](docs/screenshots/signin.png) |

---

## 📜 Policy Configuration

[`src/config/policies.yaml`](src/config/policies.yaml) is the single declarative source of rules: product interest-rate bands, RBI calling hours, violation lexicons, negation scopes, disclaimer vetoes, FSM events/deadlines/resets, circuit-breaker parameters, and Tier-2 label routing.

Policies are validated strictly with Pydantic at load and hot-reload time (rejecting undeclared FSM events, inverted rate bands, and YAML's `no → false` coercion trap), compiled once, and swapped atomically.

---

## 📁 Repository Layout

```text
.
├── README.md                  # Quick start, architecture, invariants, API/console guide, benchmarks
├── SUBMISSION.md              # Engineering submission report (<= 800 words)
├── DESIGN.md                  # Full technical & UI specification
├── Dockerfile                 # Multi-stage reproducible Python 3.12 container
├── Makefile                   # One-command build, test, benchmark, serve, and UI targets
├── pyproject.toml             # Project metadata, pytest/mypy config, mirrored dependency pins
├── requirements.txt           # Exact pinned runtime & test dependencies
├── requirements-dev.txt       # Exact pinned static-analysis dependencies (mypy, stubs)
├── data/                      # Shipped sample evaluation transcripts (sample_calls.jsonl)
├── reports/                   # Generated benchmark_report.{md,json}
├── docs/screenshots/          # Updated landing & console screenshots
├── frontend/                  # React + TypeScript console source (Vite)
├── src/
│   ├── main.py                # CLI entrypoint & FastAPI application
│   ├── config/                # Declarative policy specification (policies.yaml)
│   ├── models/                # Frozen Pydantic schemas & ingest invariants
│   ├── engine/                # Normaliser, PolicyStore, Tier 1, FSM, Tier 2, Pipeline, Ledger
│   ├── simulator/             # Train/held-out phrase bank, generator, 100k benchmark
│   └── ui/                    # Prebuilt console bundle (dashboard.html + assets/) & API helpers
└── tests/                     # 154 tests: unit, Hypothesis invariants, adversarial, concurrency, API/UI
```

### Build Reproducibility

All Python and transitive dependencies are pinned with `==` in [`requirements.txt`](requirements.txt) and mirrored in [`pyproject.toml`](pyproject.toml); the deterministic Tier-2 classifier is compiled and baked into the container image at build time. For bit-exact OS layers in Docker, pin the base image by digest:

```bash
docker build --build-arg PY_IMAGE=python:3.12-slim@sha256:<digest> -t yubi-p4-auditor:latest .
```
