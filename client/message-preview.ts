import { useEffect, useRef, useState } from "react";
import { usePaseo, type AgentRef } from "@getpaseo/plugin/client";

type Timeline = ReturnType<ReturnType<typeof usePaseo>["agents"]["ref"]>["timeline"];

function messagePreview(item: { text: string; clientMessageId?: string }) {
  const text = item.text?.replace(/\s+/g, " ").trim();
  if (!item.clientMessageId && text === "Resume working.") return "";
  if (!text || text.startsWith("The user approved the plan. Implement it now. Do not restate or revise the plan unless blocked. Approved plan:")) return "";
  return Array.from(text.slice(0, 512)).slice(0, 240).join("");
}

export async function* timelinePages(timeline: Timeline, cancelled: () => boolean, limit: number) {
  let page = await timeline.refetch({ direction: "tail", limit, projection: "projected" });
  const epoch = page.epoch;
  const cursors = new Set<string>();
  while (!cancelled()) {
    if (page.error || page.reset || page.staleCursor || page.gap || page.epoch !== epoch)
      throw new Error("Timeline changed during preview load");
    yield page;
    if (cancelled()) return;
    const cursor = page.startCursor;
    if (!page.hasOlder || !cursor) break;
    const token = JSON.stringify(cursor);
    if (cursors.has(token)) throw new Error("Repeated preview cursor");
    cursors.add(token);
    page = await timeline.refetch({ direction: "before", cursor, limit: 64, projection: "projected" });
  }
}

export async function latestText(timeline: Timeline, cancelled: () => boolean) {
  for await (const page of timelinePages(timeline, cancelled, 24)) {
    for (let index = page.entries.length - 1; index >= 0; index--) {
      const item = page.entries[index].item;
      if (item.type !== "user_message") continue;
      const text = messagePreview(item);
      if (text) return text;
    }
  }
  return "";
}

const previews = new Map<string, { stamp: string; text: string }>();
const listeners = new Map<string, Set<(text: string) => void>>();
const queue = new Set<() => void>();
let active = 0;

function remember(key: string, stamp: string, text: string) {
  previews.delete(key);
  if (previews.size >= 300) previews.delete(previews.keys().next().value!);
  previews.set(key, { stamp, text });
  listeners.get(key)?.forEach((listener) => listener(text));
}

function drain() {
  for (const job of queue) {
    if (active >= 3) break;
    queue.delete(job);
    job();
  }
}

export function useLatestText(reference: AgentRef, stamp: string, enabled: boolean, live: boolean) {
  const paseo = usePaseo();
  const { key, id, hostId } = reference;
  const [preview, setPreview] = useState(() => ({ key, text: previews.get(key)?.text }));
  const [revision, refresh] = useState(0);
  const generation = useRef(0);
  const currentStamp = useRef(stamp);
  currentStamp.current = stamp;

  useEffect(() => {
    if (!enabled) return;
    const subscribers = listeners.get(key) ?? new Set<(text: string) => void>();
    const receive = (text: string) => {
      generation.current++;
      setPreview({ key, text });
    };
    subscribers.add(receive);
    listeners.set(key, subscribers);
    return () => {
      subscribers.delete(receive);
      if (!subscribers.size) listeners.delete(key);
    };
  }, [key, enabled]);

  useEffect(() => {
    if (!enabled || !live) return;
    let disposed = false;
    let stop: (() => void) | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    function invalidate() {
      generation.current++;
      previews.delete(key);
      refresh((value) => value + 1);
    }
    function reconnect() {
      if (disposed || retry) return;
      retry = setTimeout(() => {
        retry = undefined;
        stop?.();
        connect();
        invalidate();
      }, 15000);
    }
    function connect() {
      try {
        const subscription = paseo.agents.ref(reference).timeline.subscribe(({ event }) => {
          if (disposed) return;
          if (event.type === "error") return reconnect();
          if (event.type === "timeline" && event.item.type === "user_message") {
            const text = messagePreview(event.item);
            if (!text) return;
            remember(key, currentStamp.current, text);
          } else if (["subscription_restored", "rewind", "replacement"].includes(event.type)) {
            invalidate();
          }
        });
        stop = subscription;
        void subscription.ready?.catch(reconnect);
      } catch {
        reconnect();
      }
    }
    connect();
    return () => {
      disposed = true;
      clearTimeout(retry);
      stop?.();
    };
  }, [enabled, live, hostId, id, key, paseo]);

  useEffect(() => {
    if (!enabled) return;
    const cached = previews.get(key);
    if (cached && cached.stamp === stamp) {
      setPreview({ key, text: cached.text });
      return;
    }
    const request = ++generation.current;
    const cancelled = () => request !== generation.current;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const run = async () => {
      if (cancelled()) return;
      active++;
      try {
        const text = await latestText(paseo.agents.ref(reference).timeline, cancelled);
        if (cancelled()) return;
        remember(key, stamp, text);
      } catch {
        if (!cancelled()) retry = setTimeout(() => {
          if (!cancelled()) refresh((value) => value + 1);
        }, 15000);
      } finally {
        active--;
        drain();
      }
    };
    const timer = setTimeout(() => {
      queue.add(run);
      drain();
    }, 120);
    return () => {
      generation.current++;
      queue.delete(run);
      clearTimeout(timer);
      clearTimeout(retry);
    };
  }, [enabled, hostId, id, key, paseo, stamp, revision]);
  return enabled && preview.key === key ? preview.text : undefined;
}
