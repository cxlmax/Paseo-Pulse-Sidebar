import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getPaseoClient, type AgentRef, type PluginHostSummary, type WorkspaceRef } from "@getpaseo/plugin/client";
import { onSidebarResume } from "./resume";

type Client = ReturnType<typeof getPaseoClient>;
type Page = Awaited<ReturnType<Client["agents"]["list"]>>;
type Agent = Page["entries"][number]["agent"];

export interface HistoryRow {
  reference: AgentRef;
  workspace: WorkspaceRef;
  title: string;
  provider: string;
  at: number;
  promptAt: string;
}

export function historyRow(hostId: string, agent: Agent): HistoryRow | undefined {
  const workspaceId = agent.workspaceId;
  if (!workspaceId || agent.archivedAt || agent.background || agent.labels?.["paseo.parent-agent-id"]?.trim()) return;
  const key = JSON.stringify([hostId, agent.id]);
  return {
    reference: { kind: "agent", hostId, id: agent.id, key },
    workspace: { kind: "workspace", hostId, id: workspaceId, key: JSON.stringify([hostId, workspaceId]) },
    provider: agent.provider,
    title: agent.title?.trim() ?? "",
    at: Math.max(Date.parse(agent.updatedAt) || Date.parse(agent.createdAt) || 0, Date.parse(agent.lastUserMessageAt ?? "") || 0),
    promptAt: agent.lastUserMessageAt ?? "",
  };
}

interface ArchivedRow {
  reference: AgentRef;
  archived: true;
  workspaceKey?: string;
}

type DirectoryRow = HistoryRow | ArchivedRow;
type Rows = ReadonlyMap<string, DirectoryRow>;

function directoryRow(hostId: string, agent: Agent): DirectoryRow | undefined {
  if (!agent.archivedAt) return historyRow(hostId, agent);
  const key = JSON.stringify([hostId, agent.id]);
  return {
    reference: { kind: "agent", hostId, id: agent.id, key },
    archived: true,
    workspaceKey: agent.workspaceId ? JSON.stringify([hostId, agent.workspaceId]) : undefined,
  };
}

function sameRow(left: DirectoryRow | undefined, right: DirectoryRow) {
  if (!left) return false;
  if ("archived" in right) return "archived" in left && left.workspaceKey === right.workspaceKey;
  if ("archived" in left) return false;
  return left.workspace.key === right.workspace.key && left.title === right.title &&
    left.provider === right.provider && left.at === right.at && left.promptAt === right.promptAt;
}

export function watchHost(hostId: string, publish: (rows: Rows) => void) {
  let stopped = false;
  let initialized = false;
  let rows: Rows = new Map();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let subscription: Page["subscription"];
  let detach: (() => void) | undefined;
  let loading = false;
  let pending = false;
  const changes = new Map<string, DirectoryRow | undefined>();

  function release() {
    detach?.();
    detach = undefined;
    const previous = subscription;
    subscription = undefined;
    if (previous) void previous.release().catch(() => {});
  }

  function schedule(delay: number) {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(() => void load(), delay);
  }

  function receive(key: string, row?: DirectoryRow) {
    if (stopped) return;
    if (loading) changes.set(key, row);
    if (row ? sameRow(rows.get(key), row) : !rows.has(key)) return;
    const next = new Map(rows);
    if (row) next.set(key, row);
    else next.delete(key);
    rows = next;
    publish(rows);
  }

  function listen(handle: NonNullable<Page["subscription"]>) {
    subscription = handle;
    detach = handle.subscribe({
      snapshot: () => {
        if (!loading) schedule(0);
      },
      update: (message) => {
        if (stopped || message.type !== "agent_update") return;
        const update = message.payload;
        if (update.kind === "remove") {
          receive(JSON.stringify([hostId, update.agentId]));
          schedule(0);
        } else {
          receive(JSON.stringify([hostId, update.agent.id]), directoryRow(hostId, update.agent));
        }
      },
      error: () => {
        release();
        schedule(15000);
      },
    });
  }

  async function load() {
    if (stopped) return;
    if (loading) {
      pending = true;
      return;
    }
    loading = true;
    const next = new Map<string, DirectoryRow>();
    const cursors = new Set<string>();
    let complete = false;
    try {
      const client = getPaseoClient(hostId);
      const page = { limit: 200 };
      const filter = { includeArchived: true };
      let result: Page;
      if (!subscription) {
        try {
          result = await client.agents.list({ page, filter, subscribe: {} });
          if (stopped) {
            await result.subscription?.release();
            return;
          }
          if (result.subscription) listen(result.subscription);
        } catch {
          if (stopped) return;
          release();
          result = await client.agents.list({ page, filter });
        }
      } else result = await client.agents.list({ page, filter });
      while (!stopped) {
        for (const { agent } of result.entries) {
          const row = directoryRow(hostId, agent);
          if (!row) continue;
          const key = row.reference.key;
          const previous = rows.get(key);
          next.set(key, previous && sameRow(previous, row) ? previous : row);
        }
        const cursor = result.pageInfo.nextCursor;
        if (!cursor) break;
        if (cursors.has(cursor)) throw new Error("Repeated history cursor");
        cursors.add(cursor);
        result = await client.agents.list({ page: { ...page, cursor }, filter });
      }
      if (stopped) return;
      for (const [key, row] of changes) {
        if (row) next.set(key, row);
        else next.delete(key);
      }
      if (!initialized || rows.size !== next.size || [...next].some(([key, row]) => rows.get(key) !== row)) {
        initialized = true;
        rows = next;
        publish(rows);
      }
      complete = true;
    } catch {
      return;
    } finally {
      changes.clear();
      loading = false;
      schedule(pending ? 0 : complete && subscription ? 60000 : 15000);
      pending = false;
    }
  }

  const detachResume = onSidebarResume(() => schedule(0));
  void load();
  return {
    markArchived(reference: AgentRef, workspaceKey?: string) {
      const previous = rows.get(reference.key);
      const known = previous && ("archived" in previous ? previous.workspaceKey : previous.workspace.key);
      receive(reference.key, { reference, archived: true, workspaceKey: workspaceKey ?? known });
    },
    stop() {
      stopped = true;
      detachResume();
      clearTimeout(timer);
      release();
    },
  };
}

export function useHistory(hosts: readonly PluginHostSummary[]) {
  const online = JSON.stringify(hosts.filter((host) => host.status === "online").map((host) => host.serverId).sort());
  const watchers = useRef(new Map<string, ReturnType<typeof watchHost>>());
  const [directory, setDirectory] = useState<Rows>(new Map());
  useEffect(() => {
    const ids = new Set<string>(JSON.parse(online));
    const active = watchers.current;
    function replace(hostId: string, rows?: Rows) {
      setDirectory((previous) => {
        const next = new Map(previous);
        for (const [key, row] of next) {
          if (row.reference.hostId === hostId && (rows || !("archived" in row))) next.delete(key);
        }
        if (rows) {
          for (const [key, row] of rows) next.set(key, row);
        }
        return next;
      });
    }
    for (const [id, watcher] of active) {
      if (ids.has(id)) continue;
      watcher.stop();
      active.delete(id);
      replace(id);
    }
    for (const id of ids) {
      if (!active.has(id)) active.set(id, watchHost(id, (rows) => replace(id, rows)));
    }
  }, [online]);
  useEffect(() => () => {
    for (const watcher of watchers.current.values()) watcher.stop();
    watchers.current.clear();
  }, []);
  const markArchived = useCallback((reference: AgentRef, workspaceKey?: string) => {
    watchers.current.get(reference.hostId)?.markArchived(reference, workspaceKey);
  }, []);
  return useMemo(() => {
    const history = new Map<string, HistoryRow>();
    const archivedKeys = new Set<string>();
    const workspacesWithArchives = new Set<string>();
    for (const [key, row] of directory) {
      if ("archived" in row) {
        archivedKeys.add(key);
        if (row.workspaceKey) workspacesWithArchives.add(row.workspaceKey);
      } else {
        history.set(key, row);
      }
    }
    return { history, archivedKeys, workspacesWithArchives, markArchived };
  }, [directory, markArchived]);
}
