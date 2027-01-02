# Simulation Platform Framework

Reusable application infrastructure for building engineering simulation products with independent,
evidence-backed physics engines.

**Status: F0 formally accepted 2026-12-21; F1 formally accepted 2026-12-22. F2.2 thermal integration accepted 2027-01-01. F2.3 worker lifecycle accepted 2027-01-01. F2.4 storage and exchange accepted 2027-01-01. F2.5 native replay accepted 2027-01-01. F2.6 pending owner review.** No production simulation runtime or
verified engineering application is supplied by this repository yet.

## Start here

- [F2 closeout findings and gate evidence](docs/review/f2-findings.md)
- [Priorities after F2](docs/review/f2-future-priorities.md)

- [F2.0 release and browser assessment](docs/f2-0-assessment.md)
- [F2.1 execution contracts and interfaces](docs/f2-1-contracts.md)
- [F2.2 thermal integration and evidence](docs/f2-2-thermal.md)
- [F2.3 worker lifecycle and resource controls](docs/f2-3-worker.md)
- [F2.4 local storage and bundle exchange](docs/f2-4-storage.md)
- [F2.5 native replay and reproducibility](docs/f2-5-replay.md)
- [Proposed F2 implementation plan](docs/phase-f2-plan.md)
- [F2 review decisions](docs/review/f2-plan-decisions.md)
- [Platform Foundation Architecture and Requirements Specification](docs/foundation.md)
- [Development roadmap and exit gates](docs/roadmap.md)
- [F1 implementation plan](docs/phase-f1-plan.md)
- [F1 review decision record](docs/review/f1-plan-decisions.md)
- [F1 conformance findings and traceability](docs/review/f1-findings.md)
- [F1 future development priorities](docs/review/f1-future-priorities.md)
- [Verification and validation strategy](docs/verification.md)
- [Architecture decision register](docs/adr/README.md)
- [F0 review findings and decision record](docs/review/f0-findings.md)
- [F0 future development priorities](docs/review/f0-future-priorities.md)
- [Engine capability-gap and candidate register](docs/engine-candidates.md)
- [Contributor guide](CONTRIBUTING.md)
- [Agent instructions](AGENTS.md)

## Repository boundaries

- [Simulation Engine Repository](https://github.com/jarojune/simulation-engine-repository):
  equations, numerical solvers, manifests, verification evidence, runtime and protocol.
- **Simulation Platform Framework (this repository):** reusable model editing, adapter and
  execution services, run provenance, studies, results, reporting and AI orchestration.
- Simulation applications (separate repository planned): domain-specific components, workflows and
  product experiences. Water Network Designer is the first reference application; Thermal System
  Designer is the second.

## Workspace checks

Use Node.js 24.24.0 and pnpm 10.28.0 per the [accepted assessment](docs/f1-0-assessment.md).
From the repository root run the same commands as CI.

```sh
pnpm install --frozen-lockfile --ignore-scripts --strict-peer-dependencies
pnpm exec playwright install --with-deps --only-shell chromium
pnpm verify
```

Verification covers formatting, lint, build, strict types, dependency boundaries, package imports
and foundation documents, including F1 conformance and the Chromium worker suite. Run `pnpm build` before standalone tests.
The [workspace](packages/README.md) contains no physics implementation.

Licensed under the [MIT License](LICENSE). Application licensing is decided separately.
Package publication requires a separate release acceptance gate.
