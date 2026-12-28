import { useEffect, type ComponentType } from "react";
import { useTranslation, type AgentRef } from "@getpaseo/plugin/client";
import type { PluginTheme } from "@getpaseo/plugin";
import { ConversationRename } from "./conversation-rename";
import { messages } from "./messages";

interface AgentTab {
  kind: "agent";
  id: string;
  currentTitle: string;
}

interface HostClient {
  getLastServerInfoMessage(): { serverId: string } | null;
  updateAgent(id: string, changes: { name: string }): Promise<void>;
}

interface TabRename {
  useHostRuntimeClient(hostId: string): HostClient | null;
  queryClient: { invalidateQueries(input: { queryKey: string[] }): Promise<unknown> };
  useWorkspaceTabRename(input: {
    client: HostClient | null;
    normalizedServerId: string;
    queryClient: TabRename["queryClient"];
  }): {
    renamingTab: AgentTab | null;
    handleRenameTab(tab: { target: { kind: "agent"; agentId: string } }): void;
    handleRenameModalSubmit(title: string): Promise<void>;
  };
  WorkspaceTabRenameModal: ComponentType<{
    renamingTab: AgentTab;
    onClose(): void;
    onSubmit(title: string): Promise<void>;
  }>;
}

const desktop0224 = {
  bundle: 'script[src$="/index-dce8ff286672cf877bc45ef7a9c5ed08.js"]',
  runtime: 606,
  queries: 2150,
  tabRename: 4205,
};

function getTabRename(): TabRename | undefined {
  if (typeof document === "undefined" || !document.querySelector(desktop0224.bundle)) return;
  const metro = Reflect.get(globalThis, "__r");
  if (typeof metro !== "function") return;
  try {
    const { useHostRuntimeClient } = metro(desktop0224.runtime);
    const { queryClient } = metro(desktop0224.queries);
    const { useWorkspaceTabRename, WorkspaceTabRenameModal } = metro(desktop0224.tabRename);
    if (typeof useHostRuntimeClient !== "function" || typeof queryClient?.invalidateQueries !== "function" ||
        typeof useWorkspaceTabRename !== "function" || typeof WorkspaceTabRenameModal !== "function") return;
    return { useHostRuntimeClient, queryClient, useWorkspaceTabRename, WorkspaceTabRenameModal };
  } catch {
    return;
  }
}

interface HostRuntime {
  getClient(hostId: string): HostClient | null;
}

export function getNativeRename(): TabRename | HostRuntime | undefined {
  const tabs = getTabRename();
  if (tabs) return tabs;
  const runtime = Reflect.get(globalThis, "__paseoHostRuntimeStore");
  if (typeof runtime?.getClient === "function") return runtime;
}

interface RenameProps {
  reference: AgentRef;
  initialTitle: string;
  onSaved(title: string): Promise<void>;
  close(): void;
}

export function NativeRename({
  native,
  colors,
  ...props
}: RenameProps & { native: TabRename | HostRuntime; colors: PluginTheme["colors"] }) {
  if ("useWorkspaceTabRename" in native) return <TabRenameDialog native={native} {...props} />;

  const rename = async (title: string) => {
    const { hostId, id } = props.reference;
    const client = native.getClient(hostId);
    if (client?.getLastServerInfoMessage()?.serverId !== hostId) throw new Error("Host disconnected");
    await client.updateAgent(id, { name: title });
    await props.onSaved(title);
  };

  return (
    <ConversationRename
      initialTitle={props.initialTitle}
      colors={colors}
      rename={rename}
      close={props.close}
    />
  );
}

function TabRenameDialog({
  native,
  reference,
  initialTitle,
  onSaved,
  close,
}: RenameProps & { native: TabRename }) {
  const { t: translate } = useTranslation(messages);
  const { useHostRuntimeClient, useWorkspaceTabRename, WorkspaceTabRenameModal, queryClient } = native;
  const { hostId, id } = reference;
  const client = useHostRuntimeClient(hostId);
  const { renamingTab, handleRenameTab, handleRenameModalSubmit } = useWorkspaceTabRename({
    client,
    normalizedServerId: hostId,
    queryClient,
  });
  useEffect(() => {
    handleRenameTab({ target: { kind: "agent", agentId: id } });
  }, [handleRenameTab, id]);
  if (!renamingTab || renamingTab.kind !== "agent" || renamingTab.id !== id) return null;

  async function submit(title: string) {
    if (client?.getLastServerInfoMessage()?.serverId !== hostId) {
      throw new Error(translate("renameHostUnavailable"));
    }
    await handleRenameModalSubmit(title);
    await onSaved(title.trim());
  }

  return (
    <WorkspaceTabRenameModal
      renamingTab={renamingTab.currentTitle ? renamingTab : { ...renamingTab, currentTitle: initialTitle }}
      onSubmit={submit}
      onClose={close}
    />
  );
}
