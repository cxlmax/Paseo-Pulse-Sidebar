import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  usePaseo,
  useRpc,
  useSettings,
  useTranslation,
  type AgentRef,
} from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import {
  emptyRecentTasks,
  orderRecentEntries,
  recentTasksRpc,
  sharedRecentTasks,
  type RecentTasks,
} from "../shared/recent-tasks";
import {
  changeTask, mergeDeviceTasks, removeArchivedTasks, removeDeviceEntries,
  taskKey, updateTaskTitle, type TaskAction,
} from "./task-list";
import { messages } from "./messages";
import { longTermTasks, type LongTermTask, type TaskLists } from "./preferences";
import { onSidebarResume } from "./resume";
import { remainingRepair, useTaskRepairs, type TaskRepair } from "./task-repairs";

const emptyTasks: readonly LongTermTask[] = [];

export function useTaskLists() {
  const paseo = usePaseo();
  const device = useSettings(longTermTasks);
  const shared = useSettings(sharedRecentTasks);
  const readRecent = useRpc(recentTasksRpc.read);
  const writeRecent = useRpc(recentTasksRpc.write);
  const toast = useToast();
  const { t: translate } = useTranslation(messages);
  const deviceValues = device.status === "ready" ? device.values : undefined;
  const lastGood = useRef<RecentTasks | undefined>(undefined);
  const sharedValues = shared.status === "ready" ? shared.values : lastGood.current;
  useEffect(() => {
    if (shared.status === "ready") lastGood.current = shared.values;
  }, [shared.status, sharedValues]);
  const merged = useMemo(() => deviceValues
    ? mergeDeviceTasks(sharedValues ?? emptyRecentTasks, deviceValues)
    : sharedValues, [sharedValues, deviceValues]);
  const tasks = merged?.pinned ?? emptyTasks;
  const pinnedKeys = useMemo(() => new Set(tasks.map((task) => taskKey(task.reference))), [tasks]);
  const recentOrder = useMemo(
    () => orderRecentEntries(merged ?? emptyRecentTasks),
    [merged],
  );
  const inFlight = useRef(false);
  const reloading = useRef(false);
  const reload = useRef(shared.reload);
  reload.current = shared.reload;
  const retryAfter = useRef(0);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (action: () => Promise<void>) => {
      if (inFlight.current) {
        toast.error(translate("saveTaskFailed"));
        return;
      }
      inFlight.current = true;
      setBusy(true);
      try {
        await action();
      } catch {
        void reload.current().catch(() => {});
        toast.error(translate("saveTaskFailed"));
      } finally {
        inFlight.current = false;
        setBusy(false);
      }
    },
    [toast, translate],
  );
  const updateDevice = useCallback(
    async (update: (current: TaskLists) => TaskLists) => {
      if (device.status !== "ready") {
        if (device.status === "error") await device.reload();
        throw new Error("Device task lists are not available");
      }
      const next = update(device.values);
      if (next === device.values) return;
      if (!(await device.save(next, device.revision))) {
        await device.reload();
        throw new Error("Device task lists could not be saved");
      }
    },
    [device],
  );
  const reloadRecent = shared.reload;
  const updateShared = useCallback(
    async (update: (current: RecentTasks) => RecentTasks) => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        const state = await readRecent({});
        if (state.status !== "ready") throw new Error(state.error);
        const current = sharedRecentTasks.schema.parse(state.values);
        const next = update(current);
        if (next === current) {
          await reloadRecent();
          return next;
        }
        const result = await writeRecent({ values: next, revision: state.revision });
        if (result.status === "saved") {
          await reloadRecent();
          return next;
        }
        if (result.status === "invalid") throw new Error(result.error);
      }
      throw new Error("Shared short-term tasks changed while saving");
    },
    [readRecent, reloadRecent, writeRecent],
  );

  const repair = useCallback(
    (job: TaskRepair) => {
      const keys = new Set(job.keys);
      return remainingRepair(
        job,
        async () => {
          if (job.kind === "unpin") {
            const latest = await readRecent({});
            if (latest.status !== "ready") throw new Error("Short-term tasks unavailable");
            if (
              !job.addedAt ||
              sharedRecentTasks.schema.parse(latest.values).entries[job.keys[0]] !== job.addedAt
            )
              return;
          }
          await updateDevice((current) => removeDeviceEntries(current, keys));
        },
        async () => {
          await updateShared((current) => removeArchivedTasks(current, keys));
        },
      );
    },
    [readRecent, updateDevice, updateShared],
  );
  const repairs = useTaskRepairs(busy || device.saving, repair);
  const { enqueue, writing, blockedKeys } = repairs;

  useEffect(() => {
    if (shared.status !== "ready") {
      retryAfter.current = 0;
      return;
    }
    if (
      device.status !== "ready" ||
      merged === sharedValues ||
      busy ||
      writing ||
      inFlight.current ||
      Date.now() < retryAfter.current
    )
      return;
    retryAfter.current = Date.now() + 30000;
    void run(async () => {
      await updateShared((current) => mergeDeviceTasks(current, device.values));
      retryAfter.current = 0;
    });
  }, [busy, device, merged, refresh, run, shared.status, sharedValues, updateShared, writing]);

  useEffect(() => {
    function refreshTasks() {
      if (inFlight.current || writing || reloading.current) return;
      if (retryAfter.current && Date.now() >= retryAfter.current) setRefresh((value) => value + 1);
      reloading.current = true;
      void Promise.resolve().then(() => reload.current()).catch(() => {}).finally(() => {
        reloading.current = false;
      });
    }
    const timer = setInterval(refreshTasks, 15000);
    const detachResume = onSidebarResume(refreshTasks);
    return () => {
      clearInterval(timer);
      detachResume();
    };
  }, [writing]);

  const setTask = useCallback(
    (task: LongTermTask, action: TaskAction) =>
      run(async () => {
        if (blockedKeys.has(taskKey(task.reference))) throw new Error("Task update pending");
        const key = taskKey(task.reference);
        const expected = merged?.entries[key];
        const wasPinned = pinnedKeys.has(key);
        await updateShared((current) => {
          const latest = deviceValues ? mergeDeviceTasks(current, deviceValues) : current;
          if (latest.entries[key] !== expected ||
              latest.pinned.some((entry) => taskKey(entry.reference) === key) !== wasPinned) {
            throw new Error("Task changed on another device");
          }
          return changeTask(latest, task, action);
        });
      }),
    [blockedKeys, deviceValues, merged, pinnedKeys, run, updateShared],
  );
  const renameTask = useCallback(
    (reference: AgentRef, title: string) => run(async () => {
      await updateShared((current) => updateTaskTitle(current, taskKey(reference), title));
    }),
    [run, updateShared],
  );
  const removeTasks = useCallback(
    async (references: readonly AgentRef[]) => {
      if (!references.length) return;
      const agentId = references[0].id;
      const keys = references.map(taskKey);
      const job: TaskRepair = {
        kind: "archive",
        agentId,
        owner: paseo.agents.ref(agentId).address.serverId,
        keys,
        local: true,
        shared: true,
      };
      if (inFlight.current || writing) {
        enqueue(job);
        return;
      }
      await run(async () => {
        const remaining = await repair(job);
        if (remaining) enqueue(remaining);
      });
    },
    [enqueue, paseo, repair, run, writing],
  );

  return {
    tasks,
    pinnedKeys,
    recentOrder,
    snapshots: merged?.snapshots,
    longTermStatus: shared.status,
    recentStatus: shared.status,
    repairs,
    canEditLongTerm: shared.status === "ready" && !busy && !writing,
    canEditRecent: shared.status === "ready" && !busy && !writing,
    setTask,
    renameTask,
    removeTasks,
  };
}
