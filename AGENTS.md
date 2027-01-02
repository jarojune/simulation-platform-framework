# Instructions for contributors and agents

Read [README](README.md), [foundation specification](docs/foundation.md), [roadmap](docs/roadmap.md),
[verification strategy](docs/verification.md) and the [ADR register](docs/adr/README.md) before
substantial work. Proposals require the owner's acceptance; do not change decision status yourself.

- Keep physics in the independent Simulation Engine Repository; no alternative solver here.
- Follow the current approved phase; raise scope changes for review. F0 is accepted;
  F1 is accepted. F2.6 conformance and closeout review work is authorized. Run `pnpm verify` for changes.
- Use native engines first; register gaps and propose upstream candidates before pursuing external
  production dependencies. Exceptions require explicit owner approval.
- Preserve exact engine version, contract, diagnostics, units and original run record.
- Never claim physics accuracy from smoke tests, mocks or software agreement alone.
- Never change tolerances or suppress diagnostics to make tests pass.
- Treat AI output as proposals; validate and require explicit approval before model mutation/run.
- Avoid secrets and private model contents in public commits, issues or PRs.
- Work on branches and report tests run, gaps, assumptions and risks in pull requests; require
  applicable automated checks before merge. Preserve separate findings and future priorities.
- Framework is MIT licensed; review dependencies and preserve applicable notices.
- For F0 run `node --test tests/foundation.test.mjs`; this is documentation/structure only.
