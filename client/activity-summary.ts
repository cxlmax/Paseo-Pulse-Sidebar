import type { WorkspaceIndicator } from "@getpaseo/plugin";
import type { AgentRef, Group, WorkspaceRef } from "@getpaseo/plugin/client";

export type Activity = Exclude<WorkspaceIndicator, "done">;
export type ActivityRef = AgentRef | WorkspaceRef;
export type ActivityIndex = ReadonlyMap<string, readonly ActivityRef[]>;
export type HostActivity = Record<Activity, readonly ActivityRef[]>;
export const activities = ["running", "attention", "needs_input", "failed", "waiting"] as const;
export const indicatorLabels = {
  running: "running",
  waiting: "waiting",
  attention: "unread",
  needs_input: "needsInput",
  failed: "failed",
} as const;

export function activityKey(scope: "workspace" | "host", key: string, activity: Activity) {
  return `${scope}:${activity}:${key}`;
}

export function resolveInputActivity(
  source: ReadonlyMap<string, readonly AgentRef[]>,
  pending: readonly WorkspaceRef[],
) {
  const inferred = new Set<string>();
  if (!pending.length) return { index: source as ActivityIndex, inferred };
  const index = new Map<string, readonly ActivityRef[]>(source);
  const additions = new Map<string, ActivityRef[]>();
  for (const workspace of pending) {
    const inputKey = activityKey("workspace", workspace.key, "needs_input");
    if (source.has(inputKey)) continue;
    const candidates = source.get(`candidate:${workspace.key}`);
    const target = candidates?.length === 1 ? candidates[0] : workspace;
    if (target.kind === "agent") {
      inferred.add(target.key);
      const runningKey = activityKey("workspace", workspace.key, "running");
      const remaining = source.get(runningKey)?.filter(({ key }) => key !== target.key);
      if (remaining?.length) index.set(runningKey, remaining);
      else index.delete(runningKey);
    }
    index.set(inputKey, [target]);
    const alerts = additions.get(workspace.hostId) ?? [];
    alerts.push(target);
    additions.set(workspace.hostId, alerts);
  }
  for (const [hostId, alerts] of additions) {
    const inputKey = activityKey("host", hostId, "needs_input");
    const runningKey = activityKey("host", hostId, "running");
    index.set(inputKey, [...(source.get(inputKey) ?? []), ...alerts]);
    const remaining = source.get(runningKey)?.filter(({ key }) => !inferred.has(key));
    if (remaining?.length) index.set(runningKey, remaining);
    else index.delete(runningKey);
  }
  return { index, inferred };
}

export function hostActivity(index: ActivityIndex, hostId: string): HostActivity {
  const list = (activity: Activity) => index.get(activityKey("host", hostId, activity)) ?? [];
  return {
    running: list("running"),
    waiting: list("waiting"),
    attention: list("attention"),
    needs_input: list("needs_input"),
    failed: list("failed"),
  };
}

export function withWorkspaceSignals(
  index: ActivityIndex,
  signals: readonly Group<WorkspaceRef>[],
) {
  let updated: Map<string, readonly ActivityRef[]> | undefined;
  for (const { key, items } of signals) {
    if (key !== "running" && key !== "attention" && key !== "failed" && key !== "waiting") continue;
    for (const workspace of items) {
      const status = activityKey("workspace", workspace.key, key);
      if (index.has(status) || index.has(`hidden:${workspace.key}:${key}`)) continue;
      if (key === "running" && index.has(activityKey("workspace", workspace.key, "needs_input")))
        continue;
      updated ??= new Map(index);
      updated.set(status, [workspace]);
      if (key === "waiting") {
        const host = activityKey("host", workspace.hostId, key);
        updated.set(host, [...(updated.get(host) ?? []), workspace]);
      }
    }
  }
  return updated ?? index;
}

export function taskActivity(index: ActivityIndex, references: readonly AgentRef[]) {
  const hosts = new Map<string, Set<string>>();
  for (const { hostId, id } of references) {
    const ids = hosts.get(hostId) ?? new Set<string>();
    ids.add(id);
    hosts.set(hostId, ids);
  }
  let running = 0;
  let unread = false;
  for (const [hostId, ids] of hosts) {
    const groups = hostActivity(index, hostId);
    for (const ref of groups.running) {
      if (ref.kind === "agent" && ids.has(ref.id)) running++;
    }
    unread ||= groups.attention.some((ref) => ref.kind === "agent" && ids.has(ref.id));
  }
  return { running, unread };
}

export function projectRunningCount(
  index: ActivityIndex,
  workspaces: readonly WorkspaceRef[] = [],
) {
  let running = 0;
  for (const workspace of workspaces) {
    running += index.get(activityKey("workspace", workspace.key, "running"))?.length ?? 0;
  }
  return running;
}

export function workspaceActivity(
  index: ActivityIndex,
  workspaces: readonly WorkspaceRef[] = [],
  fallback: WorkspaceIndicator = "done",
) {
  return activities.filter(
    (activity) =>
      activity === fallback ||
      workspaces.some(({ key }) => index.has(activityKey("workspace", key, activity))),
  );
}

export function primaryMotion(states: readonly Activity[]) {
  if (states.includes("running")) return "running";
  return states.includes("attention") ? "attention" : undefined;
}

export function countLabel(count: number) {
  return count > 99 ? "99+" : String(count);
}
