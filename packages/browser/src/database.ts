import type { JobEvent, ModelRevision } from "@platform/contracts";
import type { Preview } from "./protocol.js";
import { canonical } from "./json.js";
import { lineage } from "./bundle.js";

export type Pending = {
  preview: Preview;
  approvalRef: string;
  history: ModelRevision[];
  events: JobEvent[];
  created: string;
  owner: string;
};
export type Tables = {
  pending: IDBObjectStore;
  runs: IDBObjectStore;
  projects: IDBObjectStore;
};

export function connect(name: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open(name, 1);
    opening.onupgradeneeded = () => {
      for (const table of ["pending", "runs", "projects"])
        opening.result.createObjectStore(table);
    };
    opening.onerror = () => reject(opening.error);
    opening.onblocked = () => reject(Error("blocked-upgrade"));
    opening.onsuccess = () => {
      const db = opening.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}
export function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
// Only IndexedDB requests may be awaited inside this callback. Hashing and
// serialization happen before the transaction so it cannot auto-commit mid-write.
export function transaction<T>(
  db: IDBDatabase,
  mode: "readonly" | "readwrite",
  work: (tables: Tables) => Promise<T>,
) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(["pending", "runs", "projects"], mode, {
      durability: "strict",
    });
    let result: T, failure: unknown;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () =>
      reject(failure ?? tx.error ?? Error("transaction-aborted"));
    work({
      pending: tx.objectStore("pending"),
      runs: tx.objectStore("runs"),
      projects: tx.objectStore("projects"),
    }).then(
      (v) => {
        result = v;
      },
      (err) => {
        failure = err;
        try {
          tx.abort();
        } catch {
          reject(err);
        }
      },
    );
  });
}
export async function extend(
  projects: IDBObjectStore,
  revisions: readonly ModelRevision[],
) {
  const projectId = revisions[0]!.projectId;
  const existing: ModelRevision[] =
    (await request(projects.get(projectId))) ?? [];
  const history = existing.slice();
  for (const r of revisions) {
    const stored = history.find((old) => old.revisionId === r.revisionId);
    if (stored) {
      if (canonical(stored) !== canonical(r)) throw Error("revision-conflict");
    } else history.push(r);
  }
  lineage(history);
  if (history.length !== existing.length)
    await request(projects.put(history, projectId));
  return history.slice(
    0,
    history.findIndex((r) => r.revisionId === revisions.at(-1)!.revisionId) + 1,
  );
}

export function acquire(name: string) {
  return new Promise<(() => void) | null>((resolve, reject) => {
    void navigator.locks
      .request(name, { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(null);
          return;
        }
        return new Promise<void>((release) => resolve(release));
      })
      .catch(reject);
  });
}
