# F1.3 — Validation and domain projection

The owner [accepted F1.2](https://github.com/jarojune/simulation-platform-framework/pull/5#issuecomment-7932981239).
This step covers MOD-01, VAL-01 and the preparation portions of RUN-01 and VAL-02
in the [F1 plan](phase-f1-plan.md).

## Preparing a request

Use the public exports of `@platform/core`. The host supplies reviewed bindings and a
synchronous unit conversion function. Each binding covers a single domain schema ID and
version, engine ID and version, contract version and fixture flag. Duplicate keys are refused.

```ts
const prepare = createPreparer(bindings, unitPort);
const result = prepare(revision, descriptor, { requestId: "q1", seed: 42 });
if (result.ok) {
  // Keep the source revision, descriptor and any warnings with the request.
  const { revision, descriptor, request, diagnostics } = result;
}
```

1. Parse and freeze the revision and descriptor. Select an exact local binding.
2. Validate domain fields, explicit assumptions, component IDs, references and topology.
3. Project the domain payload with checked conversions. The projection receives no editor
   metadata. Preserve the original inputs and units in the separate revision.
4. Require the declared capability. Parse and freeze the projected request. Check the
   binding's parameter rules, then applicable envelope and purpose restrictions.
5. Return every diagnostic produced through the first failing stage. An error or a
   blocking diagnostic prevents request creation in the public result. A missing envelope
   check produces an explicit warning. A successful preparation can carry warnings.

Treat bindings as trusted local code. They own the domain rules, capability requirements,
explicit settings and applicable default provenance. These fixtures have no implicit
physical defaults or input events. A conversion provider must check dimensions, reject
unsupported units with ContractError and return a finite number. Unexpected programming
errors propagate. Neither the preparer nor the fixtures run an engine.

## Test scope

The [synthetic domains](../tests/fixtures/domains.mjs) use the public lookupUnit, dimEquals
and convert helpers from MIT-licensed @simengr/kernel 0.3.0 as a test-only dependency.
Supported symbols are m, km, cm, mm, ft, s and ms. Affine temperatures and arbitrary
expressions are outside this limited set. The structured fixture illustrates the
[documentary upstream baseline](f1-0-assessment.md) at b7897463acdaf38ade2a0f85f11d79f47050388d.
Both engine IDs and their versions are synthetic. The thresholds below are invented test
cases with no physical validation or real engine compatibility claim.

| Fixture | Projection and checks |
| --- | --- |
| Timer | Requires the constant-rate assumption. Convert duration to seconds. Require 0 < duration ≤ 1,000. Above 100 s retain the value and issue a warning. |
| Network | Require fixed geometry, unique components, valid endpoints and a connected graph without self-loops. Convert lengths to metres, preserving IDs and ordered node indices. Reject nonpositive lengths and block values above 10,000 m. |

Run `pnpm verify` from the root. The [validation tests](../tests/validation.test.mjs)
exercise AC-04, AC-05 and the preparation portion of AC-08. The public type test checks
that failures expose no request. Engine selection for production, manifest registration,
execution fixtures and result mapping remain F1.4 work. A caller-supplied descriptor
does not authenticate an engine or authorize execution.
