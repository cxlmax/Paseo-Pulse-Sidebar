import { useCallback, useState } from "react";
import type { PluginTheme } from "@getpaseo/plugin";
import {
  usePaseo,
  useTranslation,
  useWorkspace,
  type AgentRef,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { ArchiveDialog } from "./archive-dialog";
import type { useTaskLists } from "./long-term-tasks";
import { taskKey } from "./task-list";
import { messages } from "./messages";
import { NewConversationDialog } from "./new-conversation-dialog";
import { MenuDivider, MenuItem, RowMenu, type MenuPoint } from "./row-menu";

export interface WorkspaceMenuSelection {
  reference: WorkspaceRef;
  title: string;
  hostLabel: string;
  worktree: boolean;
  anchor: MenuPoint | null;
}

export function WorkspaceMenu({
  selection,
  conversations,
  colors,
  online,
  tasks,
  openAgent,
  close,
}: {
  selection: WorkspaceMenuSelection;
  conversations: readonly AgentRef[];
  colors: PluginTheme["colors"];
  online: boolean;
  tasks: Pick<
    ReturnType<typeof useTaskLists>,
    "canEditLongTerm" | "canEditRecent" | "pinnedKeys" | "recentOrder" | "removeTasks"
  >;
  openAgent(reference: AgentRef): void;
  close(): void;
}) {
  const { anchor, reference, title, hostLabel, worktree } = selection;
  const { canEditLongTerm, canEditRecent, pinnedKeys, recentOrder, removeTasks } = tasks;
  const { t: translate } = useTranslation(messages);
  const paseo = usePaseo();
  const toast = useToast();
  const workspace = useWorkspace(reference);
  const available = online && workspace !== null && !workspace.archivingAt;
  const canArchive =
    available &&
    (canEditLongTerm || !conversations.some((agent) => pinnedKeys.has(taskKey(agent)))) &&
    (canEditRecent || !conversations.some((agent) => recentOrder.has(taskKey(agent))));
  const canCreate = available && Boolean(workspace?.directory);
  const [action, setAction] = useState<"create" | "archive" | null>(null);
  const beginCreate = useCallback(() => setAction("create"), []);
  const beginArchive = useCallback(() => setAction("archive"), []);
  const archive = useCallback(async () => {
    const result = await paseo.workspaces.ref(reference).archive();
    if (result.error || !result.archivedAt) {
      throw new Error(result.error ?? "Workspace was not archived");
    }
    if (conversations.length > 0) await removeTasks(conversations);
    const directory = "directoryLeftBehind" in result ? result.directoryLeftBehind : null;
    if (
      directory &&
      typeof directory === "object" &&
      "path" in directory &&
      typeof directory.path === "string"
    ) {
      toast.show(translate("workspaceArchiveDirectoryKept", { path: directory.path }), {
        variant: "warning",
      });
    }
  }, [paseo, reference, removeTasks, conversations, toast, translate]);

  if (action === "create") {
    return (
      <NewConversationDialog
        reference={reference}
        title={title}
        directory={workspace?.directory ?? ""}
        hostLabel={hostLabel}
        colors={colors}
        enabled={canCreate}
        openAgent={openAgent}
        close={close}
      />
    );
  }
  if (action === "archive") {
    return (
      <ArchiveDialog
        title={translate("archiveWorkspace")}
        message={translate("workspaceArchiveConfirmation", { workspace: title, host: hostLabel })}
        warning={worktree ? translate("worktreeArchiveWarning") : undefined}
        failure={translate("workspaceArchiveFailed")}
        colors={colors}
        enabled={canArchive}
        archive={archive}
        close={close}
      />
    );
  }

  return (
    <RowMenu
      anchor={anchor}
      colors={colors}
      menuHeight={85}
      testID="plan-a-workspace-menu"
      close={close}
    >
      <MenuItem
        label={translate("newConversation")}
        icon="SquarePen"
        colors={colors}
        onPress={beginCreate}
        disabled={!canCreate}
      />
      <MenuDivider color={colors.border} />
      <MenuItem
        label={translate("archiveWorkspace")}
        icon="Archive"
        colors={colors}
        onPress={beginArchive}
        disabled={!canArchive}
      />
    </RowMenu>
  );
}
