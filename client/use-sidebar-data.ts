import { useCallback, useMemo } from "react";
import type { PluginAgentSnapshot } from "@getpaseo/plugin";
import { useAgents, useHosts, useProjects, useWorkspaces } from "@getpaseo/plugin/client";
import { agentIndicator } from "./activity";
import { activityKey, resolveInputActivity, withWorkspaceSignals } from "./activity-summary";
import { conversationIndex, orderSidebarRows, pinnedKey } from "./conversations";
import { useHistory } from "./history";
import { useSidebarOrder } from "./sidebar-order";
import { taskKey } from "./task-list";

export function isAttachedSubagent(agent: PluginAgentSnapshot) {
  return agent.parentAgentId != null || agent.parentAgent != null;
}

export function useSidebarData(menuOpen: boolean) {
  const hosts = useHosts();
  const { history, archivedKeys, workspacesWithArchives, markArchived } = useHistory(hosts);
  const projectGroups = useProjects({ orderBy: "displayName", groupBy: (item) => item.hostId });
  const workspaceGroups = useWorkspaces({
    where: (item) => !item.archivingAt && !item.background,
    orderBy: "name",
    groupBy: (item) =>
      item.project
        ? item.pinnedAt ? [pinnedKey(item.hostId), item.project.key] : item.project.key
        : item.pinnedAt ? pinnedKey(item.hostId) : `unassigned:${item.hostId}`,
  });
  const visibleWorkspaces = useMemo(
    () => new Set(workspaceGroups.flatMap((group) => group.items.map((item) => item.key))),
    [workspaceGroups],
  );
  const isTaskConversation = useCallback(
    (item: PluginAgentSnapshot) =>
      !isAttachedSubagent(item) && !item.background && !archivedKeys.has(taskKey(item.ref)) &&
      visibleWorkspaces.has(item.workspace.key),
    [archivedKeys, visibleWorkspaces],
  );
  const hostIndex = useMemo(() => new Map(hosts.map((host) => [host.serverId, host])), [hosts]);
  const agentGroups = useAgents({
    where: (item) => visibleWorkspaces.has(item.workspace.key),
    groupBy: (item) => {
      const activity = agentIndicator(item);
      if (!isTaskConversation(item)) return `hidden:${item.workspace.key}:${activity}`;
      const keys = [`conversations:${item.workspace.key}`, `time:${item.lastActivityAt}`];
      if (activity === "done" || hostIndex.get(item.hostId)?.status !== "online") return keys;
      if (activity === "running" && item.status === "running")
        keys.push(`candidate:${item.workspace.key}`);
      keys.push(
        activityKey("workspace", item.workspace.key, activity),
        activityKey("host", item.hostId, activity),
      );
      return keys;
    },
  });
  const agentIndex = useMemo(
    () => conversationIndex(agentGroups, history, visibleWorkspaces),
    [agentGroups, history, visibleWorkspaces],
  );
  const archiveOnly = useMemo(() => {
    const hidden = new Set(workspacesWithArchives);
    for (const key of agentIndex.agents.keys()) hidden.delete(key);
    return hidden;
  }, [agentIndex, workspacesWithArchives]);
  const workspaceSignals = useWorkspaces({
    where: (item) =>
      item.indicator !== "done" &&
      visibleWorkspaces.has(item.ref.key) && !archiveOnly.has(item.ref.key) &&
      hostIndex.get(item.hostId)?.status === "online",
    groupBy: (item) => item.indicator,
  });
  const { activityIndex, inferredInput } = useMemo(() => {
    const pending = workspaceSignals.find((group) => group.key === "needs_input")?.items ?? [];
    const { index, inferred } = resolveInputActivity(agentIndex.signals, pending);
    return {
      activityIndex: withWorkspaceSignals(index, workspaceSignals),
      inferredInput: inferred,
    };
  }, [agentIndex, workspaceSignals]);
  const rows = useMemo(
    () => orderSidebarRows(projectGroups, workspaceGroups, agentIndex, activityIndex, archiveOnly),
    [projectGroups, workspaceGroups, agentIndex, activityIndex, archiveOnly],
  );
  const ordered = useSidebarOrder(rows, menuOpen);
  const isConversationAvailable = useCallback(
    (item: PluginAgentSnapshot) =>
      isTaskConversation(item) && hostIndex.get(item.hostId)?.status === "online",
    [hostIndex, isTaskConversation],
  );
  return {
    ...ordered, hosts, history, archivedKeys, markArchived, hostIndex, activityIndex, inferredInput, isConversationAvailable,
    empty: projectGroups.length === 0 && ordered.workspaceIndex.size === 0,
  };
}
