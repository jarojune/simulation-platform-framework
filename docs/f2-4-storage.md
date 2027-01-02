# F2.4 · Persistent attempts and portable bundles

The owner [accepted F2.4](review/f2-plan-decisions.md) on 2027-01-01.
This increment exercises F2-AC06, F2-AC07 and evidence preservation in F2-AC09
for the accepted Thermal Network T1 workflow. It targets secure Chromium contexts
with IndexedDB, Web Locks and Web Crypto. The database schema and portable format
start at version 1. Unsupported versions fail closed. No other browser or engine
is qualified by these checks.

## Host use

Use the [F2.3 executor](f2-3-worker.md) and import openRunStore from
`@platform/browser`. For a non-root revision, save its ancestors in order with
`store.saveRevision(revision)` before dispatch. The store also registers the
current revision when it creates an attempt.

```ts
const store = await openRunStore()
try {
  const ticket = await executor.approve(revision, requestId, attemptId)
  const bundle = await store.run(executor, ticket)
  const archive = await store.exportBundle(bundle.intent.attemptId)
  // Save archive as bytes outside this origin for a backup.
} finally {
  store.close()
}
```

The low-level RunStore.create signature now requires the prepared context as
its third argument. The previous intent and approval reference alone could not
reconstruct the revision, descriptor or warnings after a crash. Use ticket.preview
for that context. This is a source-level API change. Existing record schemas are
unchanged. The run helper handles the queued acknowledgement, event writes and
finalization. Always await it before closing. Treat rejection as a storage or
execution failure. A worker completion event alone cannot establish durability.

## Consistency and recovery

- A per-attempt Web Lock spans pending creation through final commit. Another
  writer cannot take over a live job. Attempt IDs are immutable. Revisions form
  one linear history per project. Changed snapshots, forks and retired component
  reuse are refused. An earlier identical revision can have another attempt.
- Pending data and ordered events are journaled before the worker advances.
  A strict IndexedDB transaction adds the final metadata and artifact bytes
  together and removes the pending row. No overwrite operation is exposed.
- On open, recovery skips live locks. Abandoned attempts retain recorded progress
  and diagnostics and end failed with reason interrupted, even at step 100.
  Recovery cannot reconstruct uncommitted frame bytes. It withholds the result.
  No automatic retry or replay occurs. List and read expose terminal attempts.
- Storage records approval history, build and manifest identifiers, pinned npm
  integrity, user agent, creation and finalization times, fixed step budget,
  achieved time, explicit SI inputs, seed and the unavailable generator state.
  Recovered attempts record recovery time as finalization time. Physical
  validation and evidence scope remain those of the source descriptor.

## Transfer and trust

Use `store.importBundle(bytes)` in the destination. It returns created or identical.
Conflicting bytes for an existing ID fail. Read the locally assigned source with
`store.origin(id)`. An imported bundle remains untrusted regardless of its own
claims. Import cannot issue a grant, load code, retrieve remote resources or
execute a simulation. Checksums detect corruption and do not authenticate authors.
Keep secrets out of revisions and approval references. Export contains the model,
ancestor snapshots, runtime details and raw artifacts in plaintext.

The platform-run/1 envelope uses compact UTF-8 JSON with sorted object keys,
ordered arrays, finite numbers and an explicit -0 numeric token. It contains a
SHA-256 digest of the canonical payload, which includes the RunBundle, linear
history and base64 artifact entries in descriptor order. Each descriptor binds
length and SHA-256 to the original bytes. The native simengr-run/1 JSON remains
byte-exact. Reformatting or parsing and stringifying the archive can invalidate
the checksum or change signed zero. Use the byte APIs directly.

The full wire limit is the smaller of 16 MiB and the approved attempt limit.
Base64 overhead counts. The reader additionally limits nesting to 64, structural
tokens to 100,000, history to 256 revisions and artifacts to 32. It checks
canonical encoding, keys, versions, references, integrity, lineage and completed
T1 trace agreement before starting the import transaction. Duplicate or malformed
entries fail. No migration or support for alternate native formats is implied.

IndexedDB is origin and profile specific. Quota limits, eviction, private browsing
and clearing site data can remove history. Keep separate exported backups.
A storage error can also prevent recovery writes. Restore capacity and reopen.

## Verification

Use the [workspace checks](../README.md#workspace-checks). The
[Chromium storage suite](../tests/integration/storage.mjs) launches persistent
profiles under a self-only content security policy. It closes and reopens the
source browser, exercises interrupted journals and final commits, and transfers
a real worker run to a separate empty profile. It checks signed zero, duplicate
and conflicting IDs, revision retirement, corrupt and oversized input, transaction
rollback and idempotent import. Quota exhaustion is simulated by injecting
QuotaExceededError at the IndexedDB write. Transaction aborts use real IndexedDB.
Native replay after import belongs to F2.5.
