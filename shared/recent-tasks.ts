import { defineSettings, settingsRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const legacyRecentMove = z.object({ key: z.string(), at: z.string() });

export const longTermTaskSchema = z.object({
  reference: z.object({
    kind: z.literal("agent"),
    key: z.string(),
    hostId: z.string(),
    id: z.string(),
  }),
  title: z.string(),
  hostLabel: z.string(),
});

export const sharedRecentTasks = defineSettings({
  id: "recent-tasks",
  scope: "host",
  version: 1,
  schema: z.object({
    entries: z.record(z.string(), z.string().nullable()).default({}),
    pinned: z.array(longTermTaskSchema).default([]),
    removed: z.record(z.string(), z.boolean()).default({}),
    snapshots: z.record(z.string(), longTermTaskSchema).default({}),
  }),
});

export const recentTasksRpc = settingsRpc(sharedRecentTasks.id);
export type RecentTasks = z.output<typeof sharedRecentTasks.schema>;
export const emptyRecentTasks: RecentTasks = sharedRecentTasks.schema.parse({});

export function mergeLegacyRecentTasks(
  current: RecentTasks,
  recentMoves: readonly z.output<typeof legacyRecentMove>[],
): RecentTasks {
  const imported = new Map<string, string>();
  for (const { key, at } of recentMoves) {
    if (!Object.hasOwn(current.entries, key) && !imported.has(key)) imported.set(key, at);
  }
  return imported.size > 0
    ? { ...current, entries: { ...current.entries, ...Object.fromEntries(imported) } }
    : current;
}

export function setRecentEntries(
  current: RecentTasks,
  keys: readonly string[],
  addedAt: string | null,
): RecentTasks {
  const changed = keys.filter((key) => current.entries[key] !== addedAt);
  return changed.length > 0
    ? {
        ...current,
        entries: {
          ...current.entries,
          ...Object.fromEntries(changed.map((key) => [key, addedAt])),
        },
      }
    : current;
}

export function addRecentEntry(current: RecentTasks, key: string, now = Date.now()) {
  let next = now;
  for (const timestamp of Object.values(current.entries)) {
    if (!timestamp) continue;
    const time = Date.parse(timestamp);
    if (time >= next && time < 8640000000000000) next = time + 1;
  }
  return setRecentEntries(current, [key], new Date(next).toISOString());
}

export function orderRecentEntries(current: RecentTasks): Map<string, number> {
  const entries = Object.entries(current.entries)
    .filter((entry): entry is [string, string] => entry[1] !== null)
    .sort(
      ([leftKey, leftAt], [rightKey, rightAt]) =>
        rightAt.localeCompare(leftAt) || leftKey.localeCompare(rightKey),
    );
  return new Map(entries.map(([key], index) => [key, index]));
}
