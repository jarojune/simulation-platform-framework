# Contributing

F0 architecture decisions are accepted; final phase acceptance is pending. Work on a named branch tied to a phase or issue; submit a
pull request, include test evidence and risks, and leave architectural decisions to the owner.
No direct changes to main after bootstrap unless expressly approved.

Use small changes and clear commit messages. Preserve upstream engine behavior and verification
tolerances; report unexpected results rather than rewriting the physics. Record version changes,
schema migration policy and reproducibility impacts in PRs. Use stable element identifiers and
units, strict types, pure deterministic transformations and explicit side-effect boundaries.

At F0 run `node --test tests/foundation.test.mjs`. Before F1 implementation, agree on compiler,
linting, formatting and precise dependency versions under the approved TypeScript/pnpm direction.
Commit the lockfile. Never commit secrets, private model data or unlicensed assets. The framework is
MIT licensed; check dependency licenses, retain notices and respect separate data/model rights.
Package publication requires release acceptance. Passing applicable automated verification is required
before merge. Record phase findings separately from future development priorities.
