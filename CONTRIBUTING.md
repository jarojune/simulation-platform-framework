# Contributing

The foundation is under owner review. Work on a named branch tied to a phase or issue; submit a
pull request, include test evidence and risks, and leave architectural decisions to the owner.
No direct changes to main after bootstrap unless expressly approved.

Use small changes and clear commit messages. Preserve upstream engine behavior and verification
tolerances; report unexpected results rather than rewriting the physics. Record version changes,
schema migration policy and reproducibility impacts in PRs. Use stable element identifiers and
units, strict types, pure deterministic transformations and explicit side-effect boundaries.

At F0 run `node --test tests/foundation.test.mjs`. Before F1 implementation, agree on compiler,
linting, formatting, package manager and lockfile. Never commit secrets, private model data or
unlicensed assets. Public does not mean licensed for reuse: external contributions and publication
are deferred pending a license decision.
