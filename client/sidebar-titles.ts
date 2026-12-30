import { useCallback, useEffect, useMemo, useRef } from "react";
import { useRpc, useSettings, type AgentRef } from "@getpaseo/plugin/client";
import { sidebarTitles, titleRpc, type TitlePreferences } from "../shared/sidebar-titles";
import type { useTaskLists } from "./long-term-tasks";
import { onSidebarResume } from "./resume";
import { taskKey } from "./task-list";

export type TitleNames = ReadonlyMap<string, string>;
type TaskTitles = Pick<ReturnType<typeof useTaskLists>, "tasks" | "recentOrder" | "snapshots">;
const defaults = sidebarTitles.schema.parse({});

export function projectLabel(name: string, alias?: string) {
  return alias ? `${alias}(${name})` : name;
}

export function conversationTitles(
  preferences: TitlePreferences,
  { tasks, recentOrder, snapshots }: TaskTitles,
): TitleNames {
  const titles = new Map<string, string>();
  for (const key of recentOrder.keys()) titles.set(key, snapshots?.[key]?.title.trim() ?? "");
  for (const task of tasks) titles.set(taskKey(task.reference), task.title.trim());
  for (const [key, name] of Object.entries(preferences.names)) {
    if (name.trim()) titles.set(key, name.trim());
  }
  for (const [key, preview] of Object.entries(preferences.previews)) {
    if (preview) titles.delete(key);
  }
  return titles;
}

export function useSidebarTitles({ tasks, recentOrder, snapshots }: TaskTitles) {
  const settings = useSettings(sidebarTitles);
  const read = useRpc(titleRpc.read);
  const lastGood = useRef(defaults);
  const preferences = settings.status === "ready" ? settings.values : lastGood.current;
  const names = useMemo(
    () => conversationTitles(preferences, { tasks, recentOrder, snapshots }),
    [preferences, tasks, recentOrder, snapshots],
  );
  const { save, reload } = settings;
  const refresh = useRef(reload);
  useEffect(() => {
    lastGood.current = preferences;
    refresh.current = reload;
  }, [preferences, reload]);
  useEffect(() => {
    const sync = () => void refresh.current().catch(() => {});
    const detach = onSidebarResume(sync);
    const timer = setInterval(sync, 30000);
    return () => {
      detach();
      clearInterval(timer);
    };
  }, []);

  const updatePreferences = useCallback(async (update: (next: TitlePreferences) => void) => {
    for (let attempt = 0; attempt < 4; attempt++) {
      const state = await read({});
      if (state.status !== "ready") throw new Error(state.error);
      const next = sidebarTitles.schema.parse(state.values);
      update(next);
      if (await save(next, state.revision)) return;
    }
    await reload();
    throw new Error("Could not save sidebar title preference");
  }, [read, reload, save]);

  const setTitlePreference = useCallback((reference: AgentRef, title: string | null) => {
    const key = taskKey(reference);
    return updatePreferences((next) => {
      if (title === null) {
        delete next.names[key];
        next.previews[key] = true;
      } else {
        next.names[key] = title.trim();
        delete next.previews[key];
      }
    });
  }, [updatePreferences]);

  const setProjectAlias = useCallback((key: string, alias: string) => {
    return updatePreferences((next) => {
      const trimmed = alias.trim();
      if (trimmed) next.projectAliases[key] = trimmed;
      else delete next.projectAliases[key];
    });
  }, [updatePreferences]);

  return { names, setTitlePreference, projectAliases: preferences.projectAliases, setProjectAlias };
}
