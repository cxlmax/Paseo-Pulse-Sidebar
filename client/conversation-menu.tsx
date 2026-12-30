import { useCallback, useState } from "react";
import type { PluginAgentSnapshot, PluginTheme } from "@getpaseo/plugin";
import { useAgent, usePaseo, useTranslation, type AgentRef } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { ArchiveDialog } from "./archive-dialog";
import { getNativeRename, NativeRename } from "./native-rename";
import type { TaskAction } from "./task-list";
import { messages } from "./messages";
import type { LongTermTask } from "./preferences";
import { MenuDivider, MenuItem, RowMenu, type MenuEmphasis, type MenuPoint } from "./row-menu";

export interface ConversationMenuSelection {
  task: LongTermTask;
  anchor: MenuPoint | null;
  workspaceMenu?: (anchor: MenuPoint | null) => void;
}

type ConversationAction = "rename" | "archive";

function recentMenuItem({
  pinned,
  inRecent,
  available,
  canEditLongTerm,
  canEditRecent,
}: {
  pinned: boolean;
  inRecent: boolean;
  available: boolean;
  canEditLongTerm: boolean;
  canEditRecent: boolean;
}) {
  if (pinned) {
    return {
      action: "moveToRecent",
      icon: "Clock3",
      enabled: canEditRecent && canEditLongTerm && available,
    } as const;
  }
  if (inRecent) {
    return { action: "removeRecent", icon: "ListMinus", enabled: canEditRecent } as const;
  }
  return { action: "addRecent", icon: "Clock3", enabled: canEditRecent && available } as const;
}

export function ConversationMenu({
  selection,
  colors,
  emphasis,
  pinned,
  inRecent,
  canEditLongTerm,
  canEditRecent,
  historyAvailable,
  openAgent,
  isConversationAvailable,
  setTask,
  prefersTitle,
  setTitlePreference,
  renameTask,
  markArchived,
  removeTasks,
  close,
}: {
  selection: ConversationMenuSelection;
  colors: PluginTheme["colors"];
  emphasis: MenuEmphasis;
  pinned: boolean;
  inRecent: boolean;
  canEditLongTerm: boolean;
  canEditRecent: boolean;
  historyAvailable: boolean;
  openAgent(reference: AgentRef): void;
  isConversationAvailable(agent: PluginAgentSnapshot): boolean;
  prefersTitle: boolean;
  setTitlePreference(reference: AgentRef, title: string | null): Promise<void>;
  renameTask(reference: AgentRef, title: string): Promise<void>;
  setTask(task: LongTermTask, action: TaskAction): Promise<void>;
  markArchived(reference: AgentRef, workspaceKey?: string): void;
  removeTasks(references: readonly AgentRef[]): Promise<void>;
  close(): void;
}) {
  const { t: translate } = useTranslation(messages);
  const paseo = usePaseo();
  const toast = useToast();
  const { anchor, task, workspaceMenu } = selection;
  const agent = useAgent(task.reference, (snapshot) => ({
    title: snapshot.title,
    workspaceKey: snapshot.workspace.key,
    available: isConversationAvailable(snapshot),
  }));
  const available = agent?.available ?? historyAvailable;
  const canArchive = available && (!pinned || canEditLongTerm) && (!inRecent || canEditRecent);
  const [action, setAction] = useState<ConversationAction | null>(null);
  const [nativeRename] = useState(getNativeRename);
  const recentItem = recentMenuItem({
    pinned,
    inRecent,
    available,
    canEditLongTerm,
    canEditRecent,
  });
  const recentAction = recentItem.action;
  const toggleRecent = useCallback(() => {
    close();
    void setTask(task, recentAction);
  }, [close, recentAction, setTask, task]);
  const toggleLongTerm = useCallback(() => {
    close();
    void setTask(task, pinned ? "removeLongTerm" : "addLongTerm");
  }, [close, pinned, setTask, task]);
  const { reference } = task;
  const savePreference = useCallback(async (title: string | null) => {
    try {
      await setTitlePreference(reference, title);
    } catch {
      toast.error(translate("titlePreferenceFailed"));
    }
  }, [reference, setTitlePreference, toast, translate]);
  const toggleTitle = useCallback(() => {
    close();
    void savePreference(prefersTitle ? null : agent?.title?.trim() || task.title);
  }, [agent, close, prefersTitle, savePreference, task.title]);
  const beginRename = useCallback(() => {
    if (!available) return;
    if (nativeRename) {
      setAction("rename");
      return;
    }
    close();
    try {
      openAgent(reference);
      toast.show(translate("renameInTab"));
    } catch {
      toast.error(translate("conversationWorkspaceUnavailable"));
    }
  }, [available, close, nativeRename, openAgent, reference, toast, translate]);
  const onRenamed = useCallback(async (title: string) => {
    await Promise.all([
      savePreference(title),
      pinned || inRecent ? renameTask(reference, title) : undefined,
    ]);
  }, [inRecent, pinned, reference, renameTask, savePreference]);
  const beginArchive = useCallback(() => setAction("archive"), []);
  const archive = useCallback(async () => {
    const result = await paseo.agents.ref(task.reference).archive();
    if (!result?.archivedAt) throw new Error("Conversation was not archived");
    markArchived(task.reference, agent?.workspaceKey);
    await removeTasks([task.reference]);
  }, [paseo, markArchived, removeTasks, task.reference, agent?.workspaceKey]);

  if (action === "rename" && nativeRename) {
    return (
      <NativeRename
        colors={colors}
        native={nativeRename}
        reference={reference}
        initialTitle={task.title}
        onSaved={onRenamed}
        close={close}
      />
    );
  }
  if (action === "archive") {
    return (
      <ArchiveDialog
        title={translate("archiveConversation")}
        message={translate("archiveConfirmation", {
          conversation: agent?.title?.trim() || task.title,
          host: task.hostLabel,
        })}
        failure={translate("archiveFailed")}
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
      menuHeight={workspaceMenu ? 252 : 210}
      testID="plan-a-conversation-menu"
      close={close}
    >
      <MenuItem
        label={translate(nativeRename ? "rename" : "openForRename")}
        icon="Pencil"
        colors={colors}
        onPress={beginRename}
        disabled={!available || (!nativeRename && !agent)}
      />
      <MenuDivider color={colors.border} />
      <MenuItem
        label={translate(prefersTitle ? "restorePreview" : "preferTitle")}
        icon={prefersTitle ? "RotateCcw" : "Type"}
        colors={colors}
        onPress={toggleTitle}
        disabled={!prefersTitle && (!available || !task.title)}
      />
      <MenuDivider color={colors.border} />
      <MenuItem
        label={translate(recentAction)}
        icon={recentItem.icon}
        colors={colors}
        onPress={toggleRecent}
        disabled={!recentItem.enabled}
      />
      <MenuDivider color={colors.border} />
      <MenuItem
        label={translate(pinned ? "removeLongTerm" : "addLongTerm")}
        icon={pinned ? "PinOff" : "Pin"}
        colors={colors}
        emphasis={emphasis}
        onPress={toggleLongTerm}
        disabled={!canEditLongTerm || (!pinned && !available)}
      />
      {workspaceMenu ? (
        <>
          <MenuDivider color={colors.border} />
          <MenuItem
            label={translate("workspaceOptions")}
            icon="Layers"
            colors={colors}
            onPress={() => workspaceMenu(anchor)}
            disabled={!available}
          />
        </>
      ) : null}
      <MenuDivider color={colors.border} />
      <MenuItem
        label={translate("archive")}
        icon="Archive"
        colors={colors}
        onPress={beginArchive}
        disabled={!canArchive}
      />
    </RowMenu>
  );
}
