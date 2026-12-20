# Simulation Platform Framework

Reusable application infrastructure for building engineering simulation products with independent,
evidence-backed physics engines.

**Status: F0 foundation proposal — awaiting owner review.** No production simulation runtime or
verified engineering application is supplied by this repository yet.

## Start here

- [Platform Foundation Architecture and Requirements Specification](docs/foundation.md)
- [Development roadmap and exit gates](docs/roadmap.md)
- [Verification and validation strategy](docs/verification.md)
- [Architecture decision register](docs/adr/README.md)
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

## Foundation check

With Node.js 24 installed, run `node --test tests/foundation.test.mjs` from the repository root.
This checks repository structure and local documentation links only; it is not a physics test.

No license has been selected yet. Public visibility does not establish a reuse license.
