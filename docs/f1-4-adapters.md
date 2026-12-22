# F1.4 — Manifest registry and fixture adapters

The owner [accepted F1.3](https://github.com/jarojune/simulation-platform-framework/pull/6#issuecomment-7952192891).
The [approved plan](phase-f1-plan.md) limits execution to local fixtures.

## Registry and preparation

Pass an explicit list of platform EngineDescriptor records to `createRegistry` in
`@platform/core`. Each entry is validated and frozen. Selection requires an exact
engine ID, version, contract version (currently 2), capability and intent. Fixture
and production intent are separate. A registry match establishes a declared
capability only. The registry performs no remote discovery, installation or
fallback. Follow the [native candidate policy](engine-candidates.md) for gaps.

```ts
const registry = createRegistry(descriptors);
const adapter = createFixtureAdapter(registry, spec, unitPort);
const descriptor = adapter.describe();
const job = adapter.prepare(revision, { requestId: "q1", seed: 42 });
if (job.ok) {
  const report = job.executeFixture();
  // Always inspect report.record and its diagnostics before using report.envelope.
}
```

A trusted local spec supplies the binding, per-key result declarations and a
synchronous fixture function. The adapter uses [F1.3 preparation](f1-3-validation.md).
A refused preparation has diagnostics and no execution method. Invalid adapter
configuration or output throws ContractError. The host owns unique request and
revision IDs. Results must match both IDs and the engine identity.

## Mapping and evidence

For each declared element series, compare membership from the source revision
with ordered IDs from the projected request. The frozen layout maps indices to IDs.
`job.nativeIndex(resultKey, elementId)` provides the reverse lookup for that job.
`job.map(output)` accepts the declared full-precision Float64 columns in any key order.
Each column must match its quantity, unit, length and ID order. Scalar series have
one value and no element IDs. Values are copied before publication, including signed
zero. Both fixtures require finite values. Visualization samples cannot supply results.

The run record keeps preparation and native diagnostics, fixture provenance and scoped
evidence. A completed fixture with no errors or blocking diagnostics yields a result
envelope. A failed or nonconverged fixture, error or blocking diagnostic yields only
an unusable record. Version 1 parsing also rejects a nonconverged record with any
other usability status. Warnings remain visible. A usable fixture output supports
software tests only. Evidence references retain their scope and limitations.

## Verification scope

Run `pnpm verify`. The [adapter tests](../tests/adapters.test.mjs) cover AC-06
through AC-09 (ENG-01, ENG-02, RUN-01, RES-01, VAL-02, VAL-03 and PROV-01).
The [fixtures](../tests/fixtures/adapters.mjs) use fixed synthetic timer and network
values, version 0.1.0 and contract 2. The [upstream snapshot](f1-0-assessment.md)
at b7897463acdaf38ade2a0f85f11d79f47050388d supplies documentary context. Structured
model input remains labeled unreleased. No real engine was run. Runtime orchestration,
protocol decoding, artifact persistence and physical validation studies remain outside F1.4.
