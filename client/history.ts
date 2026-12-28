import { useEffect, useRef, useState } from "react";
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

type Rows = ReadonlyMap<string, HistoryRow>;

function sameRow(left: HistoryRow | undefined, right: HistoryRow) {
  return left?.workspace.key === right.workspace.key && left.title === right.title &&
    left.provider === right.provider && left.at === right.at && left.promptAt === right.promptAt;
}

export function watchHost(hostId: string, publish: (rows: Rows) => void) {
  let stopped = false;
  let rows: Rows = new Map();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let subscription: Page["subscription"];
  let detach: (() => void) | undefined;
  let loading = false;
  let pending = false;
  const changes = new Map<string, HistoryRow | undefined>();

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

  function receive(key: string, row?: HistoryRow) {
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
        if (update.kind === "remove") receive(JSON.stringify([hostId, update.agentId]));
        else receive(JSON.stringify([hostId, update.agent.id]), historyRow(hostId, update.agent));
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
    const next = new Map<string, HistoryRow>();
    const cursors = new Set<string>();
    let complete = false;
    try {
      const client = getPaseoClient(hostId);
      const page = { limit: 200 };
      let result: Page;
      if (!subscription) {
        try {
          result = await client.agents.list({ page, subscribe: {} });
          if (stopped) {
            await result.subscription?.release();
            return;
          }
          if (result.subscription) listen(result.subscription);
        } catch {
          if (stopped) return;
          release();
          result = await client.agents.list({ page });
        }
      } else result = await client.agents.list({ page });
      while (!stopped) {
        for (const { agent } of result.entries) {
          const row = historyRow(hostId, agent);
          if (!row) continue;
          const key = row.reference.key;
          const previous = rows.get(key);
          next.set(key, previous && sameRow(previous, row) ? previous : row);
        }
        const cursor = result.pageInfo.nextCursor;
        if (!cursor) break;
        if (cursors.has(cursor)) throw new Error("Repeated history cursor");
        cursors.add(cursor);
        result = await client.agents.list({ page: { ...page, cursor } });
      }
      if (stopped) return;
      for (const [key, row] of changes) {
        if (row) next.set(key, row);
        else next.delete(key);
      }
      if (rows.size !== next.size || [...next].some(([key, row]) => rows.get(key) !== row)) {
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
  return () => {
    stopped = true;
    detachResume();
    clearTimeout(timer);
    release();
  };
}

export function useHistory(hosts: readonly PluginHostSummary[]) {
  const online = JSON.stringify(hosts.filter((host) => host.status === "online").map((host) => host.serverId).sort());
  const watchers = useRef(new Map<string, () => void>());
  const [history, setHistory] = useState<Rows>(new Map());
  useEffect(() => {
    const ids = new Set<string>(JSON.parse(online));
    const active = watchers.current;
    function replace(hostId: string, rows: Rows) {
      setHistory((previous) => {
        const next = new Map(previous);
        for (const [key, row] of next) if (row.reference.hostId === hostId) next.delete(key);
        for (const [key, row] of rows) next.set(key, row);
        return next;
      });
    }
    for (const [id, stop] of active) {
      if (ids.has(id)) continue;
      stop();
      active.delete(id);
      replace(id, new Map());
    }
    for (const id of ids) {
      if (!active.has(id)) active.set(id, watchHost(id, (rows) => replace(id, rows)));
    }
  }, [online]);
  useEffect(() => () => {
    for (const stop of watchers.current.values()) stop();
    watchers.current.clear();
  }, []);
  return history;
}
