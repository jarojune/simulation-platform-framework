import type {
  JobEvent,
  RunBundle,
  ExecutionIntent,
  ModelRevision,
} from "@platform/contracts";
import {
  parseRecord,
  type RunStore,
  type ExecutionPort,
  type ApprovedExecution,
  type ArtifactSource,
} from "@platform/core";
import { pairLimits, type Preview } from "./protocol.js";
import { encode, unpack, lineage, digest } from "./bundle.js";
import { bounded, canonical } from "./json.js";
import { integrity } from "./integrity.js";
import {
  acquire,
  connect,
  extend,
  request,
  transaction,
  type Pending,
  type Tables,
} from "./database.js";

type Stored = { bytes: Uint8Array; origin: "local" | "imported" };
type Ticket = ApprovedExecution & { readonly preview: Preview };
function validatePreview(input: Preview) {
  const revision = parseRecord("ModelRevision", input.revision);
  const intent = parseRecord("ExecutionIntent", input.intent);
  const descriptor = parseRecord("EngineDescriptor", input.descriptor);
  const diagnostics = input.diagnostics.map((d) =>
    parseRecord("Diagnostic", d),
  );
  const r = intent.request;
  if (
    revision.revisionId !== r.revisionId ||
    descriptor.fixture ||
    !Object.hasOwn(integrity, "@simengr/kernel@" + intent.kernelVersion) ||
    !Object.hasOwn(integrity, "@simengr/runtime@" + intent.runtimeVersion) ||
    !Object.hasOwn(
      integrity,
      "@simengr/" + r.engineId + "@" + r.engineVersion,
    ) ||
    descriptor.engineId !== r.engineId ||
    descriptor.engineVersion !== r.engineVersion ||
    descriptor.contractVersion !== r.contractVersion ||
    canonical(revision.payload) !== canonical(r.parameters)
  )
    throw Error("preview-mismatch");
  return {
    revision,
    intent,
    descriptor,
    diagnostics,
    ...(input.replay ? { replay: input.replay } : {}),
  };
}

export async function openRunStore(name = "simulation-platform") {
  const db = await connect(name);
  const owner = crypto.randomUUID();
  const leases = new Map<string, () => void>();
  const lockName = (id: string) => JSON.stringify(["platform-run", name, id]);
  function release(id: string) {
    leases.get(id)?.();
    leases.delete(id);
  }
  function close() {
    db.close();
    for (const id of leases.keys()) release(id);
  }
  const readTx = <T>(work: (tables: Tables) => Promise<T>) =>
    transaction(db, "readonly", work);
  const write = <T>(work: (tables: Tables) => Promise<T>) =>
    transaction(db, "readwrite", work);
  async function current(
    pending: IDBObjectStore,
    id: string,
  ): Promise<Pending> {
    const row: Pending | undefined = await request(pending.get(id));
    if (!row || row.owner !== owner || !leases.has(id))
      throw Error("inactive-attempt");
    return row;
  }
  async function saveRevision(input: ModelRevision) {
    const r = parseRecord("ModelRevision", input);
    return write(async ({ projects }) => lineage(await extend(projects, [r])));
  }
  async function create(
    input: ExecutionIntent,
    approvalRef: string,
    context: Preview,
  ) {
    const preview = validatePreview(context);
    if (canonical(preview.intent) !== canonical(input) || !approvalRef.trim())
      throw Error("approval-mismatch");
    if (preview.replay) {
      const source = preview.replay.sourceId;
      if (
        source !== preview.intent.parentAttemptId ||
        (await digest(await exportBundle(source))) !==
          preview.replay.archiveSha256
      )
        throw Error("replay-parent-mismatch");
    }
    const id = preview.intent.attemptId;
    const unlock = await acquire(lockName(id));
    if (!unlock) throw Error("active-writer");
    leases.set(id, unlock);
    try {
      await write(async ({ pending, runs, projects }) => {
        if (
          (await request(runs.count(id))) ||
          (await request(pending.count(id)))
        )
          throw Error("duplicate-attempt");
        const history = await extend(projects, [preview.revision]);
        const row: Pending = {
          owner,
          preview,
          approvalRef,
          history,
          created: new Date().toISOString(),
          events: [],
        };
        checkRecovery(row);
        await request(pending.add(row, id));
      });
    } catch (e) {
      release(id);
      throw e;
    }
  }
  async function append(input: JobEvent) {
    const event = parseRecord("JobEvent", input);
    const id = event.attemptId;
    await write(async ({ pending }) => {
      const row = await current(pending, id);
      const prev = row.events.at(-1);
      if (
        event.sequence !== row.events.length ||
        event.steps > row.preview.intent.limits.steps ||
        (prev &&
          ((prev.state !== "queued" && prev.state !== "running") ||
            event.elapsedMs < prev.elapsedMs ||
            event.simulatedSeconds < prev.simulatedSeconds ||
            event.steps < prev.steps))
      )
        throw Error("event-order");
      row.events.push(event);
      checkRecovery(row);
      await request(pending.put(row, id));
    });
  }
  async function commit(
    row: Pending,
    bundle: RunBundle,
    bytes: ArtifactSource,
  ) {
    const id = bundle.intent.attemptId;
    const wire = await encode(bundle, row.history, bytes);
    await write(async ({ pending, runs }) => {
      const snapshot: Pending = await request(pending.get(id));
      if (
        !snapshot ||
        snapshot.owner !== row.owner ||
        canonical(snapshot.events) !== canonical(row.events)
      )
        throw Error("writer-conflict");
      await request(runs.add({ bytes: wire, origin: "local" }, id));
      await request(pending.delete(id));
    });
  }
  function provenance(row: Pending) {
    return {
      created: row.created,
      finished: new Date().toISOString(),
      userAgent: navigator.userAgent,
      integrity,
      parameters: "explicit SI",
      generatorState: "unavailable",
      requestedTime: "fixed step budget",
      storageVersion: 1,
    };
  }
  async function finalize(input: RunBundle, source: ArtifactSource) {
    const bundle = parseRecord("RunBundle", input);
    const id = bundle.intent.attemptId;
    const row = await readTx(({ pending }) => current(pending, id));
    const { intent, descriptor, revision } = row.preview;
    if (
      bundle.approvalRef !== row.approvalRef ||
      canonical([
        bundle.intent,
        bundle.descriptor,
        bundle.revision,
        bundle.events,
      ]) !== canonical([intent, descriptor, revision, row.events])
    )
      throw Error("journal-mismatch");
    const record = {
      ...bundle.record,
      environment: { ...bundle.record.environment, ...provenance(row) },
    };
    await commit(row, parseRecord("RunBundle", { ...bundle, record }), source);
    release(id);
  }
  function interrupted(row: Pending) {
    const id = row.preview.intent.attemptId;
    const { intent, descriptor, revision } = row.preview;
    const events = row.events.filter(
      (e) => e.state === "running" || e.state === "queued",
    );
    const base = {
      kind: "JobEvent",
      schemaVersion: 1,
      attemptId: id,
      steps: 0,
      simulatedSeconds: 0,
      elapsedMs: 0,
      diagnostics: [],
    };
    if (!events.length)
      events.push(
        parseRecord("JobEvent", {
          ...base,
          state: "queued",
          sequence: 0,
          diagnostics: row.preview.diagnostics,
        }),
      );
    events.push(
      parseRecord("JobEvent", {
        ...events.at(-1),
        state: "failed",
        reason: "interrupted",
        sequence: events.length,
        diagnostics: [],
      }),
    );
    const record = {
      kind: "RunRecord",
      schemaVersion: 1,
      request: intent.request,
      status: "failed",
      usability: "unusable",
      artifactRefs: [],
      platformVersion: "0.0.0",
      environment: {
        ...provenance(row),
        attemptId: id,
        incomplete: true,
        reason: "interrupted",
        ...(row.preview.replay
          ? { replay: { ...row.preview.replay, comparison: null } }
          : {}),
      },
      diagnostics: row.events.length
        ? row.events.flatMap((e) => e.diagnostics)
        : row.preview.diagnostics,
      evidence: descriptor.evidence,
      physicalValidation: descriptor.physicalValidation,
    };
    return parseRecord("RunBundle", {
      kind: "RunBundle",
      schemaVersion: 1,
      intent,
      descriptor,
      revision,
      approvalRef: row.approvalRef,
      retiredIds: lineage(row.history),
      events,
      record,
      artifacts: [],
    });
  }
  // Never admit a journal entry that cannot fit its eventual recovery record.
  function checkRecovery(row: Pending) {
    const bundle = interrupted(row);
    const wire = canonical({
      payload: {
        format: "platform-run/1",
        history: row.history,
        bundle,
        entries: [],
      },
      sha256: "0".repeat(64),
    });
    if (
      new TextEncoder().encode(wire).length >
      Math.min(pairLimits.maxBundleBytes, bundle.intent.limits.maxBundleBytes)
    )
      throw Error("recovery-size");
    bounded(wire);
  }
  async function recover() {
    const ids = await readTx(({ pending }) => request(pending.getAllKeys()));
    for (const key of ids) {
      const id = String(key);
      const unlock = await acquire(lockName(id));
      if (!unlock) continue;
      try {
        const row: Pending | undefined = await readTx(({ pending }) =>
          request(pending.get(id)),
        );
        if (!row) continue;
        const bundle = interrupted(row);
        await commit(row, bundle, {
          async read() {
            throw Error("no-artifacts");
          },
        });
      } finally {
        unlock();
      }
    }
  }
  async function load(id: string) {
    const stored: Stored | undefined = await readTx(({ runs }) =>
      request(runs.get(id)),
    );
    if (!stored) return;
    const { bytes, origin } = stored;
    const data = await unpack(bytes);
    if (data.bundle.intent.attemptId !== id) throw Error("id-mismatch");
    return { ...data, bytes, origin };
  }
  async function origin(id: string) {
    return (await load(id))?.origin;
  }
  async function read(id: string) {
    return (await load(id))?.bundle;
  }
  async function list() {
    return readTx(async ({ runs }) =>
      (await request(runs.getAllKeys())).map(String),
    );
  }
  function artifacts(id: string) {
    return {
      async read(key: string) {
        const data = (await load(id))?.blobs.get(key);
        if (!data) throw Error("unknown-artifact");
        return data;
      },
    };
  }
  async function exportBundle(id: string) {
    const data = await load(id);
    if (!data) throw Error("unknown-attempt");
    return data.bytes;
  }
  async function importBundle(
    input: Uint8Array,
  ): Promise<"created" | "identical"> {
    if (
      !(input instanceof Uint8Array) ||
      input.byteLength > pairLimits.maxBundleBytes
    )
      throw Error("bundle-size");
    const bytes = new Uint8Array(input);
    const { bundle, history } = await unpack(bytes);
    const id = bundle.intent.attemptId;
    return write(async ({ pending, runs, projects }) => {
      if (await request(pending.count(id))) throw Error("pending-conflict");
      const prior: Stored | undefined = await request(runs.get(id));
      const old = prior?.bytes;
      if (old) {
        if (bytes.length !== old.length || !old.every((b, i) => bytes[i] === b))
          throw Error("attempt-conflict");
        return "identical";
      }
      await extend(projects, history);
      await request(runs.add({ bytes, origin: "imported" }, id));
      return "created";
    });
  }
  async function run(executor: ExecutionPort, ticket: Ticket) {
    const { intent, preview, approvalRef } = ticket;
    const id = intent.attemptId;
    let created = false;
    try {
      const { record, result, artifacts, bytes } = await executor.start(
        ticket,
        async (event) => {
          if (event.state === "queued") {
            await create(intent, approvalRef, preview);
            created = true;
          }
          await append(event);
        },
      );
      const row = await readTx(({ pending }) => current(pending, id));
      const bundle = parseRecord("RunBundle", {
        kind: "RunBundle",
        schemaVersion: 1,
        intent,
        approvalRef,
        revision: preview.revision,
        descriptor: preview.descriptor,
        retiredIds: lineage(row.history),
        events: row.events,
        record,
        artifacts,
        ...(result ? { result } : {}),
      });
      await finalize(bundle, bytes);
      return (await read(id))!;
    } finally {
      if (created) release(id);
    }
  }
  try {
    await recover();
  } catch (e) {
    close();
    throw e;
  }
  return {
    create,
    append,
    finalize,
    read,
    list,
    artifacts,
    exportBundle,
    importBundle,
    origin,
    saveRevision,
    run,
    close,
  } satisfies RunStore & {
    origin: typeof origin;
    saveRevision: typeof saveRevision;
    run: typeof run;
    close: typeof close;
  };
}
