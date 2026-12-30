import type { AgentRef, Group, ProjectRef, WorkspaceRef } from "@getpaseo/plugin/client";
import { activityKey, type ActivityIndex } from "./activity-summary";
import type { HistoryRow } from "./history";

export interface SidebarRow {
  key: string;
  workspace: WorkspaceRef;
  agent?: AgentRef;
  activityAt?: number;
}

export function pinnedKey(hostId: string) {
  return `pinned:${hostId}`;
}

function activeFirst<Item extends { key: string }>(
  items: readonly Item[],
  active: ReadonlySet<string>,
) {
  if (items.length < 2 || !active.size) return items;
  const priority: Item[] = [];
  const rest: Item[] = [];
  for (const item of items) {
    if (active.has(item.key)) priority.push(item);
    else rest.push(item);
  }
  return priority.length && rest.length ? priority.concat(rest) : items;
}

export function conversationIndex(
  groups: readonly Group<AgentRef>[],
  history: ReadonlyMap<string, HistoryRow>,
  visible: ReadonlySet<string>,
) {
  const times = new Map<string, number>();
  const agents = new Map<string, AgentRef[]>();
  const signals = new Map<string, readonly AgentRef[]>();
  const live = new Set<string>();
  for (const { key, items } of groups) {
    if (key.startsWith("time:")) {
      const at = Date.parse(key.slice(5)) || 0;
      for (const item of items) times.set(item.key, at);
    } else if (key.startsWith("conversations:")) {
      agents.set(key.slice("conversations:".length), [...items]);
      for (const item of items) live.add(item.key);
    } else {
      signals.set(key, items);
      if (key.startsWith("hidden:")) for (const item of items) live.add(item.key);
    }
  }
  for (const [key, row] of history) {
    if (!visible.has(row.workspace.key) || live.has(key)) continue;
    const list = agents.get(row.workspace.key) ?? [];
    list.push(row.reference);
    agents.set(row.workspace.key, list);
  }
  const at = (ref: AgentRef) => Math.max(times.get(ref.key) ?? 0, history.get(ref.key)?.at ?? 0);
  const compare = (left: AgentRef, right: AgentRef) => at(right) - at(left) || left.key.localeCompare(right.key);
  for (const list of agents.values()) list.sort(compare);
  return { agents, signals, compare, at };
}

export function orderSidebarRows(
  projects: readonly Group<ProjectRef>[],
  workspaces: readonly Group<WorkspaceRef>[],
  index: ReturnType<typeof conversationIndex>,
  activity: ActivityIndex,
  archiveOnly: ReadonlySet<string>,
) {
  const activeProjects = new Set<string>();
  const pinned = new Set<string>();
  const workspaceIndex = new Map<string, readonly WorkspaceRef[]>();
  const groupRows = new Map<string, readonly SidebarRow[]>();
  for (const group of workspaces) {
    const items = group.items.filter((workspace) => !archiveOnly.has(workspace.key));
    if (!items.length) continue;
    workspaceIndex.set(group.key, items);
    if (group.key.startsWith("pinned:")) {
      for (const workspace of items) pinned.add(workspace.key);
    }
  }
  for (const [groupKey, items] of workspaceIndex) {
    const pinnedGroup = groupKey.startsWith("pinned:");
    const project = !pinnedGroup && !groupKey.startsWith("unassigned:");
    const rows: SidebarRow[] = [];
    for (const workspace of items) {
      if (project && (activity.has(activityKey("workspace", workspace.key, "running")) ||
          activity.has(activityKey("workspace", workspace.key, "attention")))) {
        activeProjects.add(groupKey);
      }
      const list = index.agents.get(workspace.key);
      if (!list?.length || (project && pinned.has(workspace.key))) {
        rows.push({ key: "workspace:" + workspace.key, workspace });
      } else {
        for (const agent of list) {
          rows.push({ key: "agent:" + agent.key, workspace, agent, activityAt: index.at(agent) });
        }
      }
    }
    const first = (row: SidebarRow) => row.agent ?? index.agents.get(row.workspace.key)?.[0];
    rows.sort((left, right) => {
      const before = first(left);
      const after = first(right);
      if (!before || !after) return Number(Boolean(after)) - Number(Boolean(before));
      return index.compare(before, after);
    });
    groupRows.set(groupKey, rows);
  }
  const projectIndex = new Map(
    projects.map((group) => [group.key, activeFirst(group.items, activeProjects)] as const),
  );
  const agents: ReadonlyMap<string, readonly AgentRef[]> = index.agents;
  return { projectIndex, workspaceIndex, groupRows, agents, pinned };
}

export function keepRowOrder<Item extends { key: string }>(
  previous: ReadonlyMap<string, readonly Item[]>,
  current: ReadonlyMap<string, readonly Item[]>,
) {
  const groups = new Map(current);
  for (const [key, items] of current) {
    const before = previous.get(key);
    if (!before || before === items || items.length < 2) continue;
    const remaining = new Map(items.map((item) => [item.key, item]));
    const ordered: Item[] = [];
    for (const item of before) {
      const next = remaining.get(item.key);
      if (next) ordered.push(next);
      remaining.delete(item.key);
    }
    groups.set(key, ordered.concat([...remaining.values()]));
  }
  return groups;
}
