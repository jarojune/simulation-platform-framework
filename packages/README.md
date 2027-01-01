# Private workspace

F1.2 exposes [versioned contracts and immutable snapshots](../docs/f1-2-contracts.md) through two ESM entry points.
F1.3 adds [validation and domain projection](../docs/f1-3-validation.md) to the core API.
F1.4 adds the [registry and fixture adapters](../docs/f1-4-adapters.md).
F2.1 adds [execution contracts and host interfaces](../docs/f2-1-contracts.md).


- `@platform/contracts` owns shared types and schema definitions. It can import only its own source.
- `@platform/core` may consume the contracts package through its public entry point. Keep host APIs,
  tooling and fixture adapters outside both packages.

Run [workspace checks](../README.md#workspace-checks) from the root. TypeScript project references
build contracts before core. The compiler excludes ambient Node and DOM types. Dependency checks
also cover type-only imports and reject cycles. Generated files belong under each package's dist/.
See the [foundation](../docs/foundation.md) for the longer-term module plan.
