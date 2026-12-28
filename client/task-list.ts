import type { AgentRef } from "@getpaseo/plugin/client";
import {
  addRecentEntry,
  mergeLegacyRecentTasks,
  setRecentEntries,
  type RecentTasks,
} from "../shared/recent-tasks";
import type { LongTermTask, TaskLists } from "./preferences";

export type TaskAction =
  | "addLongTerm"
  | "removeLongTerm"
  | "addRecent"
  | "removeRecent"
  | "moveToRecent";

export function taskKey({ hostId, id }: AgentRef): string {
  return JSON.stringify([hostId, id]);
}

export function mergeDeviceTasks(current: RecentTasks, device: TaskLists): RecentTasks {
  const merged = mergeLegacyRecentTasks(current, device.recentMoves);
  const known = new Set(merged.pinned.map((task) => taskKey(task.reference)));
  const additions = device.tasks.filter((task) => {
    const key = taskKey(task.reference);
    if (known.has(key) || merged.removed[key]) return false;
    known.add(key);
    return true;
  });
  return additions.length ? { ...merged, pinned: [...merged.pinned, ...additions] } : merged;
}

export function changeTask(current: RecentTasks, task: LongTermTask, action: TaskAction): RecentTasks {
  const key = taskKey(task.reference);
  const pinned = current.pinned.filter((entry) => taskKey(entry.reference) !== key);
  const isPinned = pinned.length !== current.pinned.length;
  const isRecent = current.entries[key] != null;
  if (action === "addLongTerm" && isPinned) return current;
  if (action === "addRecent" && (isPinned || isRecent)) return current;
  if (action === "moveToRecent" && !isPinned) return current;
  if (action === "removeRecent" && (isPinned || !isRecent)) return current;
  if (action === "removeLongTerm" && !isPinned) return current;
  const removed = { ...current.removed };
  const snapshots = { ...current.snapshots };
  if (action === "addLongTerm") {
    delete removed[key];
    return { ...current, pinned: [...pinned, task], removed };
  }
  if (action === "removeRecent") {
    delete snapshots[key];
    return { ...setRecentEntries(current, [key], null), snapshots };
  }
  removed[key] = true;
  if (action === "removeLongTerm") return { ...current, pinned, removed };
  snapshots[key] = task;
  return { ...addRecentEntry(current, key), pinned, removed, snapshots };
}

export function removeDeviceEntries(current: TaskLists, keys: ReadonlySet<string>): TaskLists {
  const tasks = current.tasks.filter((entry) => !keys.has(taskKey(entry.reference)));
  const recentMoves = current.recentMoves.filter((move) => !keys.has(move.key));
  if (tasks.length === current.tasks.length && recentMoves.length === current.recentMoves.length)
    return current;
  return { tasks, recentMoves };
}

export function removeArchivedTasks(current: RecentTasks, keys: ReadonlySet<string>): RecentTasks {
  const removed = { ...current.removed };
  const snapshots = { ...current.snapshots };
  for (const key of keys) {
    removed[key] = true;
    delete snapshots[key];
  }
  return {
    ...setRecentEntries(current, [...keys], null),
    removed,
    snapshots,
    pinned: current.pinned.filter((task) => !keys.has(taskKey(task.reference))),
  };
}

export function updateTaskTitle(current: RecentTasks, key: string, title: string): RecentTasks {
  const snapshot = current.snapshots[key];
  const pinned = current.pinned.find((task) => taskKey(task.reference) === key);
  if ((!pinned || pinned.title === title) && (!snapshot || snapshot.title === title)) return current;
  return {
    ...current,
    pinned: current.pinned.map((task) => task === pinned ? { ...task, title } : task),
    snapshots: snapshot ? { ...current.snapshots, [key]: { ...snapshot, title } } : current.snapshots,
  };
}
