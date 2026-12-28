import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { defineSettings } from "@getpaseo/plugin";
import { usePaseo, useSettings } from "@getpaseo/plugin/client";
import { z } from "zod";

const repairSchema = z.object({
  owner: z.string(),
  agentId: z.string(),
  keys: z.array(z.string()),
  kind: z.enum(["archive", "unpin"]),
  addedAt: z.string().optional(),
  local: z.boolean(),
  shared: z.boolean(),
});
const journal = defineSettings({
  id: "task-repairs",
  scope: "device",
  version: 1,
  schema: z.object({ entries: z.record(z.string(), repairSchema).default({}) }),
});

export type TaskRepair = z.output<typeof repairSchema>;

export async function remainingRepair(
  job: TaskRepair,
  local: () => Promise<void>,
  shared: () => Promise<void>,
): Promise<TaskRepair | null> {
  const [localResult, sharedResult] = await Promise.allSettled([
    job.local ? local() : undefined,
    job.shared ? shared() : undefined,
  ]);
  const failedLocal = localResult.status === "rejected";
  const failedShared = sharedResult.status === "rejected";
  if (!failedLocal && !failedShared) return null;
  if (failedLocal === job.local && failedShared === job.shared) return job;
  return { ...job, local: failedLocal, shared: failedShared };
}

const delays = [1500, 6000, 30000];

function useRepairJournal() {
  const storage = useSettings(journal);
  const [changes, setChanges] = useState<Record<string, TaskRepair | null>>({});
  const [attempt, setAttempt] = useState(0);
  const [persisting, setPersisting] = useState(false);
  const latest = useRef(storage);
  useLayoutEffect(() => {
    latest.current = storage;
  }, [storage]);
  const record = useCallback((id: string, job: TaskRepair | null) => {
    setChanges((previous) => ({ ...previous, [id]: job }));
    setAttempt(0);
  }, []);
  useEffect(() => {
    if (
      storage.status === "loading" ||
      persisting ||
      !Object.keys(changes).length ||
      attempt > delays.length
    )
      return;
    async function persist() {
      setPersisting(true);
      const store = latest.current;
      try {
        if (store.status !== "ready") {
          await store.reload();
          setAttempt((count) => count + 1);
          return;
        }
        const next = { ...store.values.entries };
        let dirty = false;
        for (const [id, job] of Object.entries(changes)) {
          if (job) next[id] = job;
          else if (next[id]) delete next[id];
          else continue;
          dirty = true;
        }
        if (dirty && !(await store.save({ entries: next }, store.revision))) {
          await store.reload();
          setAttempt((count) => count + 1);
          return;
        }
        setChanges((latestChanges) =>
          Object.fromEntries(
            Object.entries(latestChanges).filter(([id, job]) => changes[id] !== job),
          ),
        );
        setAttempt(0);
      } catch {
        setAttempt((count) => count + 1);
      } finally {
        setPersisting(false);
      }
    }
    const timer = setTimeout(() => void persist(), delays[attempt - 1] ?? 0);
    return () => clearTimeout(timer);
  }, [attempt, changes, persisting, storage.status]);
  const entries = storage.status === "ready" ? storage.values.entries : {};
  return { combined: { ...entries, ...changes }, record };
}

export function useTaskRepairs(
  busy: boolean,
  resume: (job: TaskRepair) => Promise<TaskRepair | null>,
) {
  const { combined, record } = useRepairJournal();
  const paseo = usePaseo();
  const [attempt, setAttempt] = useState(0);
  const [writing, setWriting] = useState(false);
  const inFlight = useRef(false);
  const pending = Object.entries(combined).filter((entry): entry is [string, TaskRepair] => {
    const job = entry[1];
    if (!job) return false;
    try {
      return paseo.agents.ref(job.agentId).address.serverId === job.owner;
    } catch {
      return false;
    }
  });
  const current = pending.length ? pending[attempt % pending.length] : undefined;
  const enqueue = useCallback(
    (job: TaskRepair) => {
      const id = JSON.stringify([job.owner, job.kind, job.keys]);
      record(id, job);
      setAttempt(0);
    },
    [record],
  );
  const retry = useCallback(async () => {
    if (!current || busy || inFlight.current) return;
    const [id, job] = current;
    inFlight.current = true;
    setWriting(true);
    try {
      const remaining = await resume(job);
      if (remaining !== job) record(id, remaining);
      setAttempt((count) => (remaining ? count + 1 : 0));
    } catch {
      setAttempt((count) => count + 1);
    } finally {
      inFlight.current = false;
      setWriting(false);
    }
  }, [busy, current, resume, record]);
  const latest = useRef(retry);
  useLayoutEffect(() => {
    latest.current = retry;
  }, [retry]);
  const currentId = current?.[0];
  const delay = pending.length ? delays[Math.floor(attempt / pending.length)] : undefined;
  useEffect(() => {
    if (!currentId || busy || writing || delay === undefined) return;
    const timer = setTimeout(() => void latest.current(), delay);
    return () => clearTimeout(timer);
  }, [attempt, busy, currentId, delay, writing]);
  return {
    enqueue,
    retry,
    retryDisabled: busy || writing,
    writing,
    pending: current?.[1],
    blockedKeys: new Set(pending.flatMap(([, job]) => job.keys)),
  };
}
