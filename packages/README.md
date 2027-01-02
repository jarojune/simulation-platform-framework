# Private workspace

F1.2 exposes [versioned contracts and immutable snapshots](../docs/f1-2-contracts.md) through two ESM entry points.
F1.3 adds [validation and domain projection](../docs/f1-3-validation.md) to the core API.
F1.4 adds the [registry and fixture adapters](../docs/f1-4-adapters.md).
F2.1 adds [execution contracts and host interfaces](../docs/f2-1-contracts.md).
F2.2 adds the private [thermal pair adapter](../docs/f2-2-thermal.md) in `@platform/native`.
F2.3 adds [the browser executor](../docs/f2-3-worker.md) in `@platform/browser`. Only its worker entry imports the native adapter.
F2.4 adds [persistent attempts and portable bundles](../docs/f2-4-storage.md) through `openRunStore`.
F2.5 adds [approved native replay](../docs/f2-5-replay.md) and exact checkpoint comparison.


- `@platform/contracts` owns shared types and schema definitions. It can import only its own source.
- `@platform/core` may consume the contracts package through its public entry point. Keep host APIs,
  tooling and fixture adapters outside both packages.

Run [workspace checks](../README.md#workspace-checks) from the root. TypeScript project references
build contracts before core and native. Contracts and core exclude ambient Node and DOM types. Native uses Web Crypto and structured cloning. Dependency checks
also cover type-only imports and reject cycles. Generated files belong under each package's dist/.
See the [foundation](../docs/foundation.md) for the longer-term module plan.
