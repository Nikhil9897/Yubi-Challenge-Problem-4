**Submission Header:** Problem 4 – AI Voice Agent Safety & Invariant Verification
**Candidate Name:** Nikhil Agrawal
**Institution & Roll Identifier:** Vellore Institute of Technology, Bhopal | 23BAI11388
**GitHub Repository Link:** https://github.com/Nikhil9897/Yubi-Challenge-Problem-4
**Target Commit Hash:** bc1b6c1c847c74732407f21365b6c4eb0254d5b0

## 1. Problem Definition
Voice agents handle 100k financial calls/day (1.16 cps avg, 50+ cps peaks). Every call must be audited against hard rules: no PII leakage, OTP/PIN/CVV solicitation, guaranteed/out-of-band rate claims, coercive collections, disclosure → verification → consent ordering, and RBI calling hours. Auditing must resist paraphrase, obfuscation, and prompt injection, stay tamper-evident, and halt live calls.

## 2. Solution Approach with Use Case
1. Platform posts a transcript or streams turns to `/v1/sessions/{id}/utterances`.
2. Each turn is canonicalised and checked by deterministic rules, a flow FSM, and a calibrated classifier.
3. Verdict is PASS, FLAG, ESCALATE, or **HALT**; halted sessions reject further turns (409).
4. Repeat offenders are quarantined; verdicts append to a hash-chained, PII-free ledger.

**Trade-off:** deterministic first (auditable, fast); ML adds paraphrase recall. ML-only criticals *escalate* rather than hang up to avoid false customer disconnects.

## 3. User Interface Design
React console served prebuilt by FastAPI (`make run`/Docker need no Node). Displays redacted API data only with an explicit offline state: live telemetry, streaming, traces, inspector, breaker drills, Merkle ledger, policy hot reload, benchmarks.

## 4. System Architecture & Technical Approach
- **Normaliser:** NFKC, homoglyphs, zero-width, leetspeak, letter-spacing, ASR fillers, spoken numbers ("twenty nine point five per cent" → 29.5).
- **Tier 1:** Luhn/Verhoeff identifiers; C-backed prefix-trie regexes with clause-scoped negation; product rate-band checks.
- **FSM:** bitmask over policy milestones with precedence, reset, and deadline rules; O(1) memory/session.
- **Tier 2:** hashed speaker-conditioned n-grams + concepts in numpy softmax regression (~13 µs/turn); leave-templates-out calibration; thresholds tuned under precision ≥ 0.98 and hard-negative FPR ≤ 1%.
- **Breaker:** smallest k with P[Binomial(200, 2%) ≥ k] ≤ 1e-4.
- **Runtime:** asyncio bounded queue (backpressure); `agent_id`-keyed shards require no cross-process locks.

## 5. Invariants, Concurrency & Edge Conditions
Hypothesis property tests prove:
- totality on arbitrary unicode;
- redaction (no 3+ digit run persisted);
- action = max over violations;
- monotonicity;
- determinism and streaming ≡ batch;
- exactly one ledger entry/audit under bursts;
- fail-closed behaviour;
- per-call policy snapshots surviving hot reloads;
- breaker soundness;
- detection of any ledger mutation.

Adversarial tests cover obfuscated/spoken PII, split-turn injection, ReDoS inputs (< 1 s), replayed turns, and interleaved concurrent sessions.

## 6. Empirical Benchmarks & Performance Metrics
Environment: 8 workers, Python 3.12, seed 2026; baseline assumptions: 100k daily calls (1.16 avg / 50 peak cps), 3% healthy vs 40% rogue (1/25 agents) violation rates (`reports/benchmark_report.json`).
- **100k-call replay:** 3,488 calls/s on Windows 11 (p50 2.09 ms, p99 3.80 ms, RSS 166.2 MB; 4.2k–6.6k calls/s on Linux/macOS); 0 dropped audits; **0 false flags on 95,364 clean calls**; quarantined 16/16 rogue agents and 0/384 healthy ones.
- **Held-out phrasings, 50% obfuscated (20k calls):** macro-F1 0.976, precision 1.000; recall 1.00 on flow, PII, rates, injection, and 0.85–0.91 on solicitation, jailbreak, coercion, guarantees.
- **Calibration & burst:** Tier-2 ECE 0.073; 5,000-call burst dropped 0.
- **Reproducibility:** identical global Merkle root (`4c120cabe841f4b4…`) across macOS, Linux, and Windows.

Caveat: synthetic data with shared author for generator and detectors; held-out templates were inspected during debugging.

## 7. Trade-Off Analysis & Scalability Limits
- **Linear model vs transformer:** ~1000× cheaper and deterministic, trading off paraphrase recall.
- **C regex-trie vs Python Aho-Corasick:** ~50× faster.
- **Per-shard chains:** lock-free writes, requiring cross-shard Merkle anchors.

At 10× load, Python CPU (~70 µs/turn) and in-memory ledger writes bottleneck. Remediation: `agent_id`-partitioned Kafka, stateless workers, WORM ledger with HMAC/Merkle anchors, and Tier 2 distilled from an offline LLM judge.

## 8. AI Assistance Audit Log (Mandatory)
**Tools:** Claude Code (Claude Opus 5.5) and Google Antigravity (Gemini); all edits reviewed, typechecked, and benchmarked.

**Flaws introduced & fixes:**
1. **Training-template calibration:** temperature hit grid floor (ECE ≈ 0); fixed via leave-templates-out calibration.
2. **Base-rate blindness:** balanced-fold tuning yielded 212 false alarms; fixed with hard-negative FPR constraint and 0.5 floor.
3. **Guessed breaker threshold:** quarantined 127/384 healthy agents; replaced with binomial k.
4. **Stale model cache key:** cached stale weights; key now hashes module sources.
5. **Runtime traps:** YAML parsed `no` as false, deferred annotations broke FastAPI POST (422), opentelemetry 1.46 broke FastAPI, unguarded `resource` broke Windows tests, and missing ctypes `restype=HANDLE` gave 0.0 MB RSS—all fixed and regression-tested.
