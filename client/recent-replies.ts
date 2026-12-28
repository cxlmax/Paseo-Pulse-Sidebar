import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { getPaseoClient, type AgentRef } from "@getpaseo/plugin/client";
import type { ActivityRef } from "./activity-summary";
import type { SidebarRow } from "./conversations";
import { timelinePages } from "./message-preview";
import { taskKey } from "./task-list";

type Candidate = SidebarRow & { agent: AgentRef; running: boolean };
type Candidates = ReadonlyMap<string, Candidate>;
type Timeline = Parameters<typeof timelinePages>[0];

export function replyCandidates(
  hostId: string,
  groups: ReadonlyMap<string, readonly SidebarRow[]>,
  running: readonly ActivityRef[],
  taskKeys: ReadonlySet<string>,
) {
  const active = new Set(running.map((item) => item.key));
  const candidates = new Map<string, Candidate>();
  for (const group of groups.values()) {
    for (const row of group) {
      const agent = row.agent;
      if (agent?.hostId !== hostId || candidates.has(agent.key) || taskKeys.has(taskKey(agent))) continue;
      candidates.set(agent.key, { ...row, agent, running: active.has(agent.key) });
    }
  }
  return candidates;
}

interface ReplySnapshot {
  at: number;
  cursor?: { epoch: string; seq: number; segment?: number | null };
}

export async function latestReply(timeline: Timeline, cancelled: () => boolean, previous?: ReplySnapshot) {
  let cursor: ReplySnapshot["cursor"];
  for await (const page of timelinePages(timeline, cancelled, 8)) {
    if (!cursor && page.endCursor) cursor = { ...page.endCursor, segment: page.activeSegmentStartSeq };
    for (let index = page.entries.length - 1; index >= 0; index--) {
      const { item, timestamp } = page.entries[index];
      if (item.type !== "assistant_message" || !item.text.trim()) continue;
      const replyAt = Date.parse(timestamp);
      if (Number.isFinite(replyAt)) return { at: replyAt, cursor };
    }
    const before = previous?.cursor;
    if (before && page.startCursor && page.endCursor && before.epoch === page.epoch &&
        before.segment === page.activeSegmentStartSeq && before.seq >= page.startCursor.seq &&
        before.seq <= page.endCursor.seq) {
      return { at: previous.at, cursor };
    }
  }
  return { at: 0, cursor };
}

interface ReplyRecord {
  checked?: number;
  running?: boolean;
  reply: ReplySnapshot;
  retryAt: number;
  loading: boolean;
}

export function trackReplies(publish: (keys: string[]) => void) {
  const records = new Map<string, ReplyRecord>();
  let candidates: Candidates = new Map();
  let visible: string[] = [];
  let active = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let paused = true;
  let generation = 0;

  function rank() {
    const keys = [...records]
      .filter(([, record]) => record.reply.at > 0)
      .sort(([left, before], [right, after]) => after.reply.at - before.reply.at || left.localeCompare(right))
      .slice(0, 5)
      .map(([key]) => key);
    if (keys.length === visible.length && keys.every((key, index) => key === visible[index])) return;
    visible = keys;
    publish(keys);
  }

  async function check(candidate: Candidate, record: ReplyRecord) {
    const { agent, activityAt, running } = candidate;
    const request = generation;
    const cancelled = () => generation !== request || records.get(agent.key) !== record;
    record.loading = true;
    active++;
    try {
      await Promise.resolve();
      if (cancelled()) return;
      const timeline = getPaseoClient(agent.hostId).agents.ref(agent.id).timeline;
      const reply = await latestReply(timeline, cancelled, record.reply);
      if (cancelled()) return;
      record.checked = activityAt;
      record.running = running;
      record.retryAt = Date.now() + (running ? 3000 : 0);
      const changed = record.reply.at !== reply.at;
      record.reply = reply;
      if (changed && (visible.length < 5 || visible.includes(agent.key) ||
          reply.at >= records.get(visible[4])!.reply.at)) rank();
    } catch {
      if (!cancelled()) record.retryAt = Date.now() + 15000;
    } finally {
      record.loading = false;
      active--;
      schedule();
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (paused || active >= 2) return;
    const now = Date.now();
    let next = Infinity;
    for (const [key, candidate] of candidates) {
      const record = records.get(key)!;
      if (record.loading) continue;
      const changed = record.checked !== candidate.activityAt || record.running !== candidate.running;
      if (!changed && !candidate.running) continue;
      if (record.retryAt > now) {
        next = Math.min(next, record.retryAt);
        continue;
      }
      void check(candidate, record);
      if (active >= 2) break;
    }
    if (Number.isFinite(next)) timer = setTimeout(schedule, Math.max(0, next - Date.now()));
  }

  return {
    update(rows: Candidates) {
      paused = false;
      candidates = new Map([...rows].sort(([, left], [, right]) =>
        (right.activityAt ?? 0) - (left.activityAt ?? 0)));
      for (const key of records.keys()) if (!rows.has(key)) records.delete(key);
      for (const key of rows.keys()) {
        if (!records.has(key)) records.set(key, { reply: { at: 0 }, retryAt: 0, loading: false });
      }
      rank();
      schedule();
    },
    pause() {
      paused = true;
      generation++;
      clearTimeout(timer);
    },
  };
}

export function useRecentReplies(
  hostId: string,
  enabled: boolean,
  groups: ReadonlyMap<string, readonly SidebarRow[]>,
  running: readonly ActivityRef[],
  taskKeys: ReadonlySet<string>,
  hold: boolean,
) {
  const [keys, setKeys] = useState<string[]>([]);
  const tracker = useMemo(() => trackReplies(setKeys), [hostId]);
  const candidates = useMemo(
    () => replyCandidates(hostId, groups, running, taskKeys),
    [hostId, groups, running, taskKeys],
  );
  useEffect(() => () => tracker.pause(), [tracker]);
  useEffect(() => {
    if (enabled) tracker.update(candidates);
    else tracker.pause();
  }, [candidates, enabled, tracker]);
  const last = useRef(keys);
  useLayoutEffect(() => {
    if (!hold) last.current = keys;
  }, [hold, keys]);
  if (!enabled) return [];
  return (hold ? last.current : keys).flatMap((key) => {
    const row = candidates.get(key);
    return row ? [row] : [];
  });
}
