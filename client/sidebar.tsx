import { useCallback, useContext, useMemo, useState, type ReactNode, type Ref } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  useColorScheme,
  type LayoutChangeEvent,
  type PressableStateCallbackType,
} from "react-native";
import type { PluginAgentSnapshot, PluginTheme } from "@getpaseo/plugin";
import {
  useAgent,
  useAgents,
  useProject,
  useRpc,
  useSettings,
  useTranslation,
  useWorkspace,
  type AgentRef,
  type PluginHostSummary,
  type PluginSidebarViewProps,
  type ProjectRef,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { Icon, ProviderIcon, ScrollView, useToast } from "@getpaseo/plugin/client/ui";
import { openExplorerRpc } from "../shared/explorer";
import { ActivityFill, agentIndicator, isDarkSurface, useSidebarMotion } from "./activity";
import {
  activities,
  hostActivity,
  indicatorLabels,
  primaryMotion,
  projectRunningCount,
  taskActivity,
  workspaceActivity,
  type Activity,
  type ActivityIndex,
  type HostActivity,
} from "./activity-summary";
import { ActivitySymbol, HostActivityActions, activityColor } from "./host-activity";
import { ConversationMenu, type ConversationMenuSelection } from "./conversation-menu";
import { createSectionDisclosure, type Disclosure, type DisclosureFor } from "./disclosure";
import { hierarchyStickers, hostStickers, type HierarchyLevel } from "./hierarchy-stickers";
import { HostEffectContext } from "./host-running";
import { useTaskLists } from "./long-term-tasks";
import { taskKey } from "./task-list";
import { useLatestText } from "./message-preview";
import { useRecentReplies } from "./recent-replies";
import { projectLabel, useSidebarTitles, type TitleNames } from "./sidebar-titles";
import type { HistoryRow } from "./history";
import { messages } from "./messages";
import { NameDialog } from "./name-dialog";
import {
  isNightNotebook,
  nightNotebookFlash,
  nightNotebookStickers,
  nightNotebookTasks,
  nightNotebookTheme,
} from "./night-notebook";
import {
  appearance,
  defaultAppearance,
  expandedSections,
  hostIconEffects,
  rowHeights,
  type HostIcon,
  type HostKind,
  type LongTermTask,
  type MotionRate,
} from "./preferences";
import { useRowMenuTrigger, type MenuPoint, type WebMenuEvents } from "./row-menu";
import { RunningEcg, ecgWidth } from "./running-ecg";
import { RunningIndicator, type RunningTheme } from "./running-indicator";
import { pinnedKey, type SidebarRow } from "./conversations";
import { isAttachedSubagent, useSidebarData } from "./use-sidebar-data";
import { useHostIcons } from "./use-host-icons";
import { WorkspaceMenu, type WorkspaceMenuSelection } from "./workspace-menu";

interface Presentation extends RunningTheme {
  minHeight: number;
  flashRate: MotionRate;
  notebook: boolean;
  flashOpacity: number;
  flashColor?: string;
  themed: ReturnType<typeof createThemedStyles>;
}

const rowGap = 6;
const rowRadius = 5;
const disclosureSize = 12;
const stickerSize = 20;

type SidebarActivity = "running" | "attention";

function useRowButtonStyle({ themed, minHeight }: Presentation, depth: number, indentOffset = 0) {
  const base = useMemo(
    () => ({
      ...styles.button,
      minHeight,
      paddingStart: 8 + depth * 12 - indentOffset,
    }),
    [minHeight, depth, indentOffset],
  );
  return useCallback(
    ({ pressed }: PressableStateCallbackType) => [base, pressed && themed.pressed],
    [base, themed.pressed],
  );
}

function Heading({ label, presentation }: { label: string; presentation: Presentation }) {
  return (
    <Text accessibilityRole="header" style={presentation.themed.heading}>
      {label}
    </Text>
  );
}

function IconButton({
  label,
  icon,
  onPress,
  presentation,
}: {
  label: string;
  icon: string;
  onPress(): void;
  presentation: Presentation;
}) {
  const { colors, themed } = presentation;
  const buttonStyle = useCallback(
    ({ pressed }: PressableStateCallbackType) => [themed.iconButton, pressed && themed.pressed],
    [themed],
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={buttonStyle}
    >
      <Icon name={icon} size={13} color={colors.foregroundMuted} />
    </Pressable>
  );
}

function GroupHeading({
  label,
  disclosure,
  presentation,
  icon,
  states,
  runningCount = 0,
  groups,
  stacked,
  secondary,
  depth = 0,
  children,
  testID,
}: {
  label: string;
  disclosure: Disclosure;
  presentation: Presentation;
  icon?: HostIcon;
  states: readonly Activity[];
  runningCount?: number;
  groups?: HostActivity;
  stacked?: boolean;
  secondary?: string;
  depth?: number;
  children?: ReactNode;
  testID?: string;
}) {
  const { t: translate } = useTranslation(messages);
  const { colors, notebook, themed } = presentation;
  const buttonStyle = useRowButtonStyle(presentation, depth);
  const chevron = disclosure.open ? "ChevronDown" : "ChevronRight";
  const folder = disclosure.open ? "FolderOpen" : "Folder";
  const rowActivity = !icon && !disclosure.open ? primaryMotion(states) : undefined;
  const layout = stacked ? styles.stacked : styles.groupRow;
  const statusLabels = states
    .filter((state) => !groups || state === "failed" || state === "needs_input" || state === "waiting")
    .map((state) =>
      state === "running" && runningCount > 1
        ? translate("runningCount", { count: runningCount })
        : translate(indicatorLabels[state]),
    );
  if (groups)
    statusLabels.unshift(
      translate("hostActivityCounts", {
        running: groups.running.length,
        unread: groups.attention.length,
      }),
    );
  return (
    <View style={rowActivity ? themed.frame : layout}>
      <SidebarActivityFill activity={rowActivity} presentation={presentation} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[label, secondary, ...statusLabels].filter(Boolean).join(" · ")}
        aria-expanded={disclosure.open}
        disabled={disclosure.disabled}
        onPress={disclosure.toggle}
        testID={testID}
        style={buttonStyle}
      >
        <Icon
          name={notebook ? chevron : folder}
          size={notebook ? disclosureSize : 13}
          color={colors.foregroundMuted}
        />
        {!icon && notebook ? <HierarchyIcon kind="project" /> : null}
        {icon ? <HostActivityIcon name={icon} states={states} presentation={presentation} /> : null}
        <Text numberOfLines={1} style={depth ? themed.groupTitle : themed.hostTitle}>
          {label}
        </Text>
        {secondary ? (
          <Text numberOfLines={1} style={themed.meta}>
            {secondary}
          </Text>
        ) : null}
        {!icon ? (
          <StatusMarkers
            states={states}
            projectRunning={runningCount}
            presentation={presentation}
          />
        ) : null}
      </Pressable>
      {children}
    </View>
  );
}

function SidebarActivityFill({
  activity,
  presentation,
}: {
  activity?: SidebarActivity;
  presentation: Presentation;
}) {
  if (!activity) return null;
  const { colors, motion, flashColor, flashOpacity } = presentation;
  return (
    <ActivityFill
      running={activity === "running"}
      rate={activity === "running" ? presentation.sweepRate : presentation.flashRate}
      motion={motion}
      colors={colors}
      flashOpacity={flashOpacity}
      flashColor={flashColor}
    />
  );
}

function HostActivityIcon({
  name,
  states,
  presentation,
}: {
  name: HostIcon;
  states: readonly Activity[];
  presentation: Presentation;
}) {
  const activity = primaryMotion(states);
  const color = activityColor(activity, presentation);
  const sticker = hostStickers[name];
  return (
    <View aria-hidden>
      <View testID="plan-a-host-icon" style={styles.hostIcon}>
        {sticker ? (
          <Icon icon={sticker} size={stickerSize} />
        ) : (
          <Icon name={name} size={14} color={color} />
        )}
        <SidebarActivityFill activity={activity} presentation={presentation} />
      </View>
      {states.includes("attention") ? (
        <View testID="plan-a-host-unread-dot" style={presentation.themed.unreadDot} />
      ) : null}
    </View>
  );
}

function HierarchyIcon({ kind }: { kind: HierarchyLevel }) {
  const effect = useContext(HostEffectContext);
  return <Icon icon={hierarchyStickers[effect][kind]} size={stickerSize} />;
}

function NavigationIcon({
  kind,
  provider,
  hostId,
  presentation,
}: {
  kind: "workspace" | "agent";
  provider?: string;
  hostId?: string;
  presentation: Presentation;
}) {
  if (presentation.notebook) return <HierarchyIcon kind={kind} />;
  const color = presentation.colors.foregroundMuted;
  if (provider) return <ProviderIcon provider={provider} hostId={hostId} size={14} color={color} />;
  const icon = kind === "workspace" ? "Layers" : "MessageSquare";
  return <Icon name={icon} size={13} color={color} />;
}

function NavigationRow({
  label,
  secondary,
  states,
  selected,
  disclosure,
  depth,
  kind,
  provider,
  providerHostId,
  children,
  presentation,
  testID,
  buttonTestID,
  disabled,
  pinned,
  taskRow,
  frameRef,
  menuEvents,
  onPress,
}: {
  label: string;
  secondary?: string;
  states: readonly Activity[];
  selected: boolean;
  disclosure?: "expanded" | "collapsed" | "leaf";
  depth: number;
  kind: "workspace" | "agent";
  provider?: string;
  providerHostId?: string;
  children?: ReactNode;
  presentation: Presentation;
  testID: string;
  buttonTestID?: string;
  disabled?: boolean;
  pinned?: boolean;
  taskRow?: boolean;
  frameRef?: Ref<View>;
  menuEvents?: WebMenuEvents;
  onPress(): void;
}) {
  const { t: translate } = useTranslation(messages);
  const { colors, themed, notebook } = presentation;
  const disclosureWidth = disclosureSize + rowGap;
  let indentOffset = 0;
  if (!notebook && disclosure) indentOffset = disclosureWidth;
  if (notebook && depth > 0 && !disclosure) indentOffset = -disclosureWidth;
  const buttonStyle = useRowButtonStyle(presentation, depth, indentOffset);
  const expandable = disclosure === "expanded" || disclosure === "collapsed";
  const status = states.map((state) => translate(indicatorLabels[state]));
  const activity = disclosure === "expanded" ? undefined : primaryMotion(states);
  return (
    <View
      ref={frameRef}
      testID={testID}
      style={selected ? themed.selectedFrame : themed.frame}
      {...menuEvents}
    >
      <SidebarActivityFill activity={activity} presentation={presentation} />
      {selected ? (
        <View
          pointerEvents="none"
          aria-hidden
          testID="plan-a-selection-accent"
          style={themed.accent}
        />
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[label, secondary, ...status].filter(Boolean).join(" · ")}
        aria-current={selected ? true : undefined}
        aria-expanded={expandable ? disclosure === "expanded" : undefined}
        testID={buttonTestID}
        disabled={disabled}
        onPress={onPress}
        style={buttonStyle}
      >
        {disclosure ? (
          <View style={styles.disclosureSlot} aria-hidden>
            {expandable ? (
              <Icon
                name={disclosure === "expanded" ? "ChevronDown" : "ChevronRight"}
                size={disclosureSize}
                color={colors.foregroundMuted}
              />
            ) : null}
          </View>
        ) : null}
        <NavigationIcon
          kind={kind}
          provider={provider}
          hostId={providerHostId}
          presentation={presentation}
        />
        <View style={styles.titleColumn}>
          <Text numberOfLines={1} style={themed.title}>
            {label}
          </Text>
          {secondary ? (
            <Text numberOfLines={1} style={themed.meta}>
              {secondary}
            </Text>
          ) : null}
        </View>
        {pinned ? <Icon name="Pin" size={12} color={colors.foregroundMuted} /> : null}
        <StatusMarkers states={states} taskRow={taskRow} presentation={presentation} />
      </Pressable>
      {children}
    </View>
  );
}

function StatusMarkers({
  states,
  taskRow,
  projectRunning,
  presentation,
}: {
  states: readonly Activity[];
  taskRow?: boolean;
  projectRunning?: number;
  presentation: Presentation;
}) {
  return (
    <>
      {states.map((state) =>
        state === "running" && projectRunning ? (
          <RunningIndicator
            key={state}
            count={projectRunning}
            scope="project"
            theme={presentation}
          />
        ) : (
          <RowStatus key={state} indicator={state} taskRow={taskRow} presentation={presentation} />
        ),
      )}
    </>
  );
}

function RowStatus({
  indicator,
  taskRow,
  presentation,
}: {
  indicator: Activity;
  taskRow?: boolean;
  presentation: Presentation;
}) {
  const { t: translate } = useTranslation(messages);
  if (indicator === "needs_input" || indicator === "failed" || indicator === "waiting") {
    return (
      <View aria-hidden testID={`plan-a-status-${indicator}`}>
        <ActivitySymbol activity={indicator} theme={presentation} />
      </View>
    );
  }
  if (presentation.notebook && indicator === "attention") {
    return (
      <View aria-hidden>
        <Icon icon={nightNotebookStickers.unread} size={15} />
      </View>
    );
  }
  if (!taskRow) return <View aria-hidden style={presentation.themed[indicator]} />;
  if (indicator === "running") {
    return (
      <RunningEcg
        color={presentation.colors.accent}
        motion={presentation.motion}
        rate={presentation.sweepRate}
        testID="plan-a-task-ecg"
      />
    );
  }
  return (
    <Text aria-hidden numberOfLines={1} style={presentation.themed.meta}>
      {translate("unreadShort")}
    </Text>
  );
}

interface ConversationRows {
  titleNames: TitleNames;
  history: ReadonlyMap<string, HistoryRow>;
  archivedKeys: ReadonlySet<string>;
  openWorkspace(reference: WorkspaceRef): void;
  hosts: ReadonlyMap<string, PluginHostSummary>;
  inferredInput: ReadonlySet<string>;
  pinnedKeys: ReadonlySet<string>;
  web: boolean;
  showMenu(selection: ConversationMenuSelection): void;
}

function describeConversation(
  snapshot: PluginAgentSnapshot | null,
  host: PluginHostSummary | undefined,
  saved: LongTermTask | undefined,
  history: HistoryRow | undefined,
  reference: AgentRef,
  preferredTitle: string | undefined,
  untitled: string,
) {
  const canOpen = host?.status === "online" && Boolean(snapshot || history);
  return {
    canOpen,
    title: snapshot?.title?.trim() || history?.title || preferredTitle || saved?.title || untitled,
    hostLabel: host?.label ?? saved?.hostLabel ?? reference.hostId,
    indicator: snapshot && canOpen ? agentIndicator(snapshot) : ("done" as const),
    unavailable:
      host?.status === "online" ? ("conversationUnavailable" as const) : ("offline" as const),
  };
}

function AgentRow({
  workspaceMenu,
  workspaceAction,
  reference,
  depth,
  active,
  taskRow = false,
  saved,
  presentation,
  conversations,
  open,
}: {
  reference: AgentRef;
  depth: number;
  active: boolean;
  taskRow?: boolean;
  workspaceAction?: ReactNode;
  workspaceMenu?: (anchor: MenuPoint | null) => void;
  saved?: LongTermTask;
  presentation: Presentation;
  conversations: ConversationRows;
  open(ref: AgentRef): void;
}) {
  const agent = useAgent(reference);
  const history = conversations.history.get(reference.key);
  const key = taskKey(reference);
  const preferredTitle = conversations.titleNames.get(key);
  const showPreview = preferredTitle === undefined;
  const toast = useToast();
  const { t: translate } = useTranslation(messages);
  const host = conversations.hosts.get(reference.hostId);
  const {
    title,
    hostLabel,
    canOpen,
    indicator: reported,
    unavailable,
  } = describeConversation(agent, host, saved, history, reference, preferredTitle, translate("untitled"));
  const preview = useLatestText(
    reference,
    history?.promptAt || agent?.lastActivityAt || String(history?.at ?? ""),
    canOpen && showPreview,
    active || reported === "running",
  );
  const { showMenu, web, pinnedKeys, inferredInput } = conversations;
  const indicator = inferredInput.has(reference.key) ? "needs_input" : reported;
  const show = useCallback(
    (anchor: MenuPoint | null) => showMenu({ task: { reference, title, hostLabel }, anchor, workspaceMenu }),
    [hostLabel, reference, showMenu, title, workspaceMenu],
  );
  const { frameRef, menuEvents, openMore } = useRowMenuTrigger(web, show);
  const onPress = useCallback(() => {
    try {
      if (agent) open(reference);
      else if (history) conversations.openWorkspace(history.workspace);
    } catch {
      toast.error(translate("conversationWorkspaceUnavailable"));
    }
  }, [agent, conversations, history, open, reference, toast, translate]);
  const states = useMemo<Activity[]>(() => (indicator === "done" ? [] : [indicator]), [indicator]);
  if (!agent && !saved && !history) return null;
  const subtitle = canOpen ? hostLabel : `${hostLabel} · ${translate(unavailable)}`;
  return (
    <NavigationRow
      label={showPreview && preview ? preview : title}
      secondary={taskRow ? subtitle : undefined}
      states={states}
      selected={active}
      depth={depth}
      kind="agent"
      provider={agent?.provider ?? history?.provider}
      providerHostId={reference.hostId}
      presentation={presentation}
      testID={`plan-a-agent-${reference.hostId}:${reference.id}`}
      buttonTestID="plan-a-open-conversation"
      disabled={!canOpen}
      pinned={!taskRow && pinnedKeys.has(key)}
      taskRow={taskRow}
      frameRef={frameRef}
      menuEvents={menuEvents}
      onPress={onPress}
    >
      {workspaceAction}
      <IconButton
        label={translate("conversationActions", { conversation: title })}
        icon="EllipsisVertical"
        presentation={presentation}
        onPress={openMore}
      />
    </NavigationRow>
  );
}

interface SidebarTree {
  hold: boolean;
  taskKeys: ReadonlySet<string>;
  groupRows: ReadonlyMap<string, readonly SidebarRow[]>;
  agents: ReadonlyMap<string, readonly AgentRef[]>;
  activityIndex: ActivityIndex;
  pinnedWorkspaces: ReadonlySet<string>;
  workspaces: ReadonlyMap<string, readonly WorkspaceRef[]>;
  view: PluginSidebarViewProps;
  presentation: Presentation;
  conversations: ConversationRows;
  disclosure: DisclosureFor;
  projectAliases: Readonly<Record<string, string>>;
  editProjectAlias(key: string, name: string): void;
  showWorkspaceMenu(selection: WorkspaceMenuSelection): void;
}

function WorkspaceRow({
  reference,
  agentRef,
  depth,
  tree,
  taskPresentation,
}: {
  reference: WorkspaceRef;
  agentRef?: AgentRef;
  depth: number;
  tree: SidebarTree;
  taskPresentation?: Presentation;
}) {
  const workspace = useWorkspace(reference);
  const openExplorer = useRpc(openExplorerRpc);
  const toast = useToast();
  const { t: translate } = useTranslation(messages);
  const { view, conversations, showWorkspaceMenu } = tree;
  const presentation = taskPresentation ?? tree.presentation;
  const agentRefs = tree.agents.get(reference.key) ?? [];
  const title = workspace?.title?.trim() || workspace?.name || "";
  const hostLabel = conversations.hosts.get(reference.hostId)?.label ?? reference.hostId;
  const worktree = workspace?.kind === "worktree";
  const show = useCallback(
    (anchor: MenuPoint | null) =>
      showWorkspaceMenu({ reference, title, hostLabel, worktree, anchor }),
    [hostLabel, reference, showWorkspaceMenu, title, worktree],
  );
  const { frameRef, menuEvents, openMore } = useRowMenuTrigger(conversations.web, show);
  const open = useCallback(() => {
    view.navigation.openWorkspace(reference);
  }, [reference, view.navigation]);
  if (!workspace) return null;
  const selected = view.active.workspace?.key === reference.key;
  if (agentRef) {
    return (
      <AgentRow
        reference={agentRef}
        workspaceMenu={show}
        taskRow={Boolean(taskPresentation)}
        depth={depth}
        active={selected && (view.active.agent?.key === agentRef.key || (!view.active.agent && agentRefs.length === 1))}
        open={view.navigation.openAgent}
        presentation={presentation}
        conversations={conversations}
        workspaceAction={
          <IconButton
            label={translate("openExplorer")}
            icon="Folder"
            presentation={presentation}
            onPress={async () => {
              try {
                const result = await openExplorer({ hostId: agentRef.hostId, agentId: agentRef.id });
                if (!result.opened) toast.error(translate("explorerHostOnly"));
              } catch {
                toast.error(translate("explorerFailed"));
              }
            }}
          />
        }
      />
    );
  }
  const states = workspaceActivity(
    tree.activityIndex,
    [reference],
    workspace.indicator === "failed" ? "failed" : "done",
  );
  return (
    <View>
      <NavigationRow
        label={title}
        states={states}
        selected={selected}
        disclosure="leaf"
        depth={depth}
        kind="workspace"
        presentation={presentation}
        testID={`plan-a-workspace-${reference.hostId}:${reference.id}`}
        buttonTestID="plan-a-workspace-primary"
        disabled={false}
        frameRef={frameRef}
        menuEvents={menuEvents}
        onPress={open}
      >
        <IconButton
          label={translate("workspaceActions", { workspace: title })}
          icon="EllipsisVertical"
          presentation={presentation}
          onPress={openMore}
        />
      </NavigationRow>
    </View>
  );
}

function PinnedLink({ reference, tree }: { reference: WorkspaceRef; tree: SidebarTree }) {
  const workspace = useWorkspace(reference);
  const { t: translate } = useTranslation(messages);
  const { presentation, view } = tree;
  const style = useRowButtonStyle(presentation, 2);
  const open = useCallback(
    () => view.navigation.openWorkspace(reference),
    [view.navigation, reference],
  );
  if (!workspace) return null;
  const title = workspace.title?.trim() || workspace.name;
  const states = workspaceActivity(tree.activityIndex, [reference]);
  return (
    <Pressable
      style={style}
      accessibilityRole="button"
      accessibilityLabel={[
        translate("openPinned", { workspace: title }),
        ...states.map((state) => translate(indicatorLabels[state])),
      ].join(" · ")}
      testID={`plan-a-pinned-link-${reference.hostId}:${reference.id}`}
      onPress={open}
    >
      <Icon name="Pin" size={12} color={presentation.colors.foregroundMuted} />
      <View style={styles.titleColumn}>
        <Text numberOfLines={1} style={presentation.themed.title}>
          {title}
        </Text>
      </View>
      <StatusMarkers states={states} presentation={presentation} />
      <Icon name="ArrowUpRight" size={12} color={presentation.colors.foregroundMuted} />
    </Pressable>
  );
}

function ProjectSection({ reference, tree }: { reference: ProjectRef; tree: SidebarTree }) {
  const project = useProject(reference);
  const { t: translate } = useTranslation(messages);
  const open = useCallback(
    () => tree.view.navigation.openProject(reference),
    [reference, tree.view.navigation],
  );
  if (!project) return null;
  const aliasKey = JSON.stringify([reference.hostId, reference.id]);
  const label = projectLabel(project.displayName, tree.projectAliases[aliasKey]);
  const disclosure = tree.disclosure(`project:${reference.key}`);
  const projectWorkspaces = tree.workspaces.get(reference.key);
  const states = workspaceActivity(tree.activityIndex, projectWorkspaces);
  const rows = disclosure.open ? tree.groupRows.get(reference.key) : undefined;
  return (
    <View>
      <GroupHeading
        label={label}
        disclosure={disclosure}
        presentation={tree.presentation}
        testID={`plan-a-project-${reference.hostId}:${reference.id}`}
        states={states}
        runningCount={projectRunningCount(tree.activityIndex, projectWorkspaces)}
        depth={1}
      >
        <IconButton
          label={translate("editProjectAlias", { project: label })}
          icon="Pencil"
          presentation={tree.presentation}
          onPress={() => tree.editProjectAlias(aliasKey, project.displayName)}
        />
        <IconButton
          label={translate("newWorkspace", { project: label })}
          icon="Plus"
          presentation={tree.presentation}
          onPress={open}
        />
      </GroupHeading>
      {rows?.map(({ key, workspace, agent }) => {
        if (agent && tree.taskKeys.has(taskKey(agent))) return null;
        return tree.pinnedWorkspaces.has(workspace.key) ? (
          <PinnedLink key={key} reference={workspace} tree={tree} />
        ) : (
          <WorkspaceRow key={key} reference={workspace} agentRef={agent} depth={2} tree={tree} />
        );
      })}
    </View>
  );
}

const taskColors = {
  light: {
    longTerm: { background: "#cde9d7", pressed: "#c2e0ce" },
    recent: { background: "#dce6fa", pressed: "#d0dff8" },
    latest: { background: "#ede5fa", pressed: "#e0d4f5" },
    foreground: "#242b28",
    foregroundMuted: "#354a40",
    emphasis: { foreground: "#206446", background: "#e9f3ec" },
    flash: "#5eb183",
  },
  dark: {
    longTerm: { background: "#234636", pressed: "#2b503f" },
    recent: { background: "#232f50", pressed: "#2a395d" },
    latest: { background: "#372b4b", pressed: "#463760" },
    foreground: "#e6ebe9",
    foregroundMuted: "#d0dbd5",
    emphasis: { foreground: "#7bcea3", background: "#2b3a32" },
    flash: "#38815e",
  },
} as const;

const notebookMenuEmphasis = {
  foreground: nightNotebookTheme.colors.accent,
  background: nightNotebookTheme.colors.sidebarSelected,
};

const taskSections = {
  longTerm: { testID: "plan-a-long-term", icon: "Pin" },
  recent: { testID: "plan-a-recent", icon: "Clock3" },
  latest: { testID: "plan-a-latest-tasks", icon: "MessageSquare" },
} as const;

type TaskKind = keyof typeof taskSections;

function taskSectionAppearance(kind: TaskKind, base: Presentation, dark: boolean) {
  const palette = dark ? taskColors.dark : taskColors.light;
  const notebookSection = base.notebook ? nightNotebookTasks[kind] : undefined;
  const { background, pressed } = notebookSection ?? palette[kind];
  const colors = {
    ...base.colors,
    foreground: base.notebook ? base.colors.foreground : palette.foreground,
    foregroundMuted: base.notebook ? base.colors.foregroundMuted : palette.foregroundMuted,
    accent: base.notebook ? base.colors.accent : palette.emphasis.foreground,
    surface2: background,
  };
  const minHeight = base.minHeight + 3;
  const presentation: Presentation = {
    ...base,
    colors,
    minHeight,
    flashColor: base.flashColor ?? palette.flash,
    themed: createThemedStyles({ colors, minHeight, notebook: base.notebook, pressed }),
  };
  const backgroundStyle = { backgroundColor: background };
  const frameStyle = notebookSection
    ? [backgroundStyle, styles.notebookTaskCard, { borderColor: notebookSection.border }]
    : backgroundStyle;
  const titleStyle = notebookSection
    ? [presentation.themed.groupTitle, styles.notebookTaskTitle, { color: notebookSection.title }]
    : presentation.themed.groupTitle;
  return { presentation, frameStyle, titleStyle };
}

function TaskSection({
  kind,
  activity,
  count,
  disclosure,
  sectionAppearance,
  empty,
  children,
}: {
  kind: TaskKind;
  count: number;
  disclosure: Disclosure;
  sectionAppearance: ReturnType<typeof taskSectionAppearance>;
  activity: ReturnType<typeof taskActivity>;
  empty: string;
  children: ReactNode;
}) {
  const { t: translate } = useTranslation(messages);
  const { presentation, frameStyle, titleStyle } = sectionAppearance;
  const { colors, notebook, themed } = presentation;
  const buttonStyle = useRowButtonStyle(presentation, 0);
  const section = taskSections[kind];
  const { running } = activity;
  const unread = !disclosure.open && activity.unread;
  const showHint = !running && !unread;
  return (
    <View testID={section.testID} style={frameStyle}>
      <View style={unread ? themed.frame : styles.groupRow}>
        {unread ? <SidebarActivityFill activity="attention" presentation={presentation} /> : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={[
            translate(kind),
            running ? translate("runningCount", { count: running }) : null,
            unread ? translate("unread") : null,
          ]
            .filter(Boolean)
            .join(" · ")}
          aria-expanded={disclosure.open}
          disabled={disclosure.disabled}
          onPress={disclosure.toggle}
          style={buttonStyle}
        >
          <Icon
            name={disclosure.open ? "ChevronDown" : "ChevronRight"}
            size={12}
            color={colors.foregroundMuted}
          />
          {!notebook ? (
            <Icon
              name={section.icon}
              size={13}
              color={kind === "longTerm" ? colors.accent : colors.foregroundMuted}
            />
          ) : null}
          <Text numberOfLines={1} style={titleStyle}>
            {translate(kind)}
          </Text>
          <RunningIndicator count={running} scope="section" theme={presentation} />
          {unread ? (
            <View aria-hidden style={themed.attention} testID="plan-a-section-unread" />
          ) : null}
          {notebook && showHint ? (
            <Icon icon={nightNotebookStickers[kind]} size={stickerSize} />
          ) : null}
          {!notebook && showHint ? (
            <Text numberOfLines={1} style={themed.manual}>
              {translate(kind === "latest" ? "byReplyTime" : "manualOnly")}
            </Text>
          ) : null}
          <Text style={themed.count}>{count}</Text>
        </Pressable>
      </View>
      {disclosure.open ? (
        <View style={styles.taskRows}>
          {count ? children : <Text style={themed.taskEmpty}>{empty}</Text>}
        </View>
      ) : null}
    </View>
  );
}

const longTermMessage = {
  loading: "loading",
  ready: "longTermEmpty",
  error: "tasksUnavailable",
  invalid: "tasksUnavailable",
} as const;
const recentMessage = {
  loading: "loading",
  ready: "recentEmpty",
  error: "recentSyncUnavailable",
  invalid: "recentSyncUnavailable",
} as const;

function TaskShelf({
  tree,
  dark,
  lists,
  recent,
  hostIcons,
}: {
  tree: SidebarTree;
  dark: boolean;
  lists: ReturnType<typeof useTaskLists>;
  recent: readonly AgentRef[];
  hostIcons: Readonly<Record<string, HostIcon>>;
}) {
  const { t: translate } = useTranslation(messages);
  const { presentation, conversations, disclosure, view } = tree;
  const latest = useRecentReplies(
    conversations.hosts,
    tree.groupRows,
    tree.activityIndex,
    tree.taskKeys,
    tree.hold,
  );
  const pinnedSubagents = useAgents({
    where: (item) => isAttachedSubagent(item) && lists.pinnedKeys.has(taskKey(item.ref)),
  });
  const longTerm = useMemo(() => {
    if (!pinnedSubagents.length && !conversations.archivedKeys.size) return lists.tasks;
    const hiddenKeys = new Set(pinnedSubagents.map(taskKey));
    return lists.tasks.filter(({ reference }) => {
      const key = taskKey(reference);
      return !hiddenKeys.has(key) && !conversations.archivedKeys.has(key);
    });
  }, [lists.tasks, pinnedSubagents, conversations.archivedKeys]);
  const longTermAppearance = useMemo(
    () => taskSectionAppearance("longTerm", presentation, dark),
    [dark, presentation],
  );
  const recentAppearance = useMemo(
    () => taskSectionAppearance("recent", presentation, dark),
    [dark, presentation],
  );
  const latestAppearance = useMemo(
    () => taskSectionAppearance("latest", presentation, dark),
    [dark, presentation],
  );
  const { notebook, colors } = presentation;
  const { frameStyle, dividerStyle } = useMemo(() => {
    const border = { borderColor: colors.border };
    return {
      frameStyle: notebook ? styles.notebookShelf : [styles.taskShelf, border],
      dividerStyle: [styles.divider, notebook && styles.notebookDivider, border],
    };
  }, [notebook, colors.border]);
  const open = view.navigation.openAgent;
  const active = view.active.agent?.key;
  const longTermGroup = disclosure("long-term");
  const recentGroup = disclosure("recent");
  const latestGroup = disclosure("latest-tasks");
  const longTermActivity = useMemo(
    () =>
      taskActivity(
        tree.activityIndex,
        longTerm.map((item) => item.reference),
      ),
    [longTerm, tree.activityIndex],
  );
  const recentActivity = useMemo(
    () => taskActivity(tree.activityIndex, recent),
    [recent, tree.activityIndex],
  );
  const { pending, retry, retryDisabled } = lists.repairs;
  function taskRow(reference: AgentRef, saved?: LongTermTask) {
    const icon = hostIcons[reference.hostId] ?? "Server";
    return (
      <HostEffectContext.Provider key={taskKey(reference)} value={hostIconEffects[icon]}>
        <AgentRow
          reference={reference}
          saved={saved}
          depth={0}
          active={active === reference.key}
          taskRow
          presentation={lists.pinnedKeys.has(taskKey(reference)) ? longTermAppearance.presentation : recentAppearance.presentation}
          conversations={conversations}
          open={open}
        />
      </HostEffectContext.Provider>
    );
  }
  return (
    <View testID="plan-a-task-shelf" style={frameStyle}>
      {pending ? (
        <Pressable
          accessibilityRole="button"
          testID="plan-a-task-retry"
          onPress={retry}
          disabled={retryDisabled}
          style={styles.repair}
        >
          <Text style={presentation.themed.title}>
            {translate(pending.kind === "unpin" ? "unpinPending" : "archiveCleanupPending")}{" "}
            {translate("retryTask")}
          </Text>
        </Pressable>
      ) : null}
      <TaskSection
        kind="longTerm"
        sectionAppearance={longTermAppearance}
        disclosure={longTermGroup}
        activity={longTermActivity}
        count={longTerm.length}
        empty={translate(longTermMessage[lists.longTermStatus])}
      >
        {longTerm.map((task) => taskRow(task.reference, task))}
      </TaskSection>
      <View testID="plan-a-task-divider" style={dividerStyle} />
      <TaskSection
        kind="recent"
        sectionAppearance={recentAppearance}
        disclosure={recentGroup}
        activity={recentActivity}
        count={recent.length}
        empty={translate(recentMessage[lists.recentStatus])}
      >
        {recent.map((reference) => taskRow(reference, lists.snapshots?.[taskKey(reference)]))}
      </TaskSection>
      <View style={dividerStyle} />
      <TaskSection
        kind="latest"
        sectionAppearance={latestAppearance}
        disclosure={latestGroup}
        activity={taskActivity(tree.activityIndex, latest.map((row) => row.agent))}
        count={latest.length}
        empty={translate("latestEmpty")}
      >
        {latest.map(({ agent, workspace }) => (
          <HostEffectContext.Provider
            key={agent.key}
            value={hostIconEffects[hostIcons[agent.hostId] ?? "Server"]}
          >
            <WorkspaceRow
              reference={workspace}
              agentRef={agent}
              depth={0}
              tree={tree}
              taskPresentation={latestAppearance.presentation}
            />
          </HostEffectContext.Provider>
        ))}
      </TaskSection>
    </View>
  );
}

type SidebarMenuSelection =
  | { kind: "project"; key: string; name: string; alias: string }
  | ({ kind: "conversation" } & ConversationMenuSelection)
  | ({ kind: "workspace" } & WorkspaceMenuSelection);

export function PlanASidebar(view: PluginSidebarViewProps) {
  const { t: translate } = useTranslation(messages);
  const toast = useToast();
  const settings = useSettings(appearance);
  const sections = useSettings(expandedSections);
  const lists = useTaskLists();
  const { names: titleNames, setTitlePreference, projectAliases, setProjectAlias } = useSidebarTitles(lists);
  const [menu, setMenu] = useState<SidebarMenuSelection | null>(null);
  const {
    hosts, history, archivedKeys, markArchived, hostIndex, projectIndex, workspaceIndex, agents, groupRows,
    pinned: pinnedWorkspaces, hold, scrollEvents, activityIndex, inferredInput, isConversationAvailable, empty,
  } = useSidebarData(menu !== null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const editProjectAlias = useCallback(
    (key: string, name: string) =>
      setMenu({ kind: "project", key, name, alias: projectAliases[key] ?? "" }),
    [projectAliases],
  );
  const showConversationMenu = useCallback(
    (selection: ConversationMenuSelection) => setMenu({ kind: "conversation", ...selection }),
    [],
  );
  const showWorkspaceMenu = useCallback(
    (selection: WorkspaceMenuSelection) => setMenu({ kind: "workspace", ...selection }),
    [],
  );
  const {
    density,
    darkFlash,
    lightFlash,
    hostKinds,
    sweepRate,
    cradleThreshold,
    flashRate,
    vibrate,
  } = settings.status === "ready" ? settings.values : defaultAppearance;
  const hostIds = useMemo(() => hosts.map(({ serverId }) => serverId), [hosts]);
  const hostIcons = useHostIcons(hostIds, settings);
  const colors = view.theme.colors;
  const scheme = useColorScheme();
  const platform = view.layout.platform;
  const motion = useSidebarMotion(platform);
  const dark = isDarkSurface(colors.surface0, scheme === "dark");
  const notebook = isNightNotebook(colors);
  const minHeight = view.layout.compact ? Math.max(rowHeights[density], 40) : rowHeights[density];
  const flashOpacity = Number(dark ? darkFlash : lightFlash) / 100;
  const presentation = useMemo<Presentation>(
    () => ({
      colors,
      minHeight,
      motion,
      sweepRate,
      cradleThreshold,
      flashRate,
      notebook,
      flashOpacity,
      flashColor: notebook ? nightNotebookFlash : undefined,
      themed: createThemedStyles({ colors, minHeight, notebook }),
    }),
    [colors, minHeight, motion, sweepRate, cradleThreshold, flashRate, notebook, flashOpacity],
  );

  const taskKeys = useMemo(
    () => new Set([...lists.pinnedKeys, ...lists.recentOrder.keys()]),
    [lists.pinnedKeys, lists.recentOrder],
  );
  const recentPosition = (reference: AgentRef) => lists.recentOrder.get(taskKey(reference));
  const recent = useMemo(() => {
    const visible = new Map<string, AgentRef>();
    for (const group of agents.values()) {
      for (const reference of group) visible.set(taskKey(reference), reference);
    }
    const rows: AgentRef[] = [];
    for (const key of lists.recentOrder.keys()) {
      if (lists.pinnedKeys.has(key) || archivedKeys.has(key)) continue;
      const reference = visible.get(key) ?? lists.snapshots?.[key]?.reference;
      if (reference) rows.push(reference);
    }
    return rows;
  }, [agents, lists.recentOrder, lists.pinnedKeys, lists.snapshots, archivedKeys]);
  const web = platform === "web";
  const conversations = useMemo<ConversationRows>(
    () => ({
      history,
      archivedKeys,
      titleNames,
      openWorkspace: view.navigation.openWorkspace,
      hosts: hostIndex,
      inferredInput,
      pinnedKeys: lists.pinnedKeys,
      web,
      showMenu: showConversationMenu,
    }),
    [history, archivedKeys, titleNames, view.navigation.openWorkspace, hostIndex, inferredInput, lists.pinnedKeys, showConversationMenu, web],
  );
  const disclosure = useMemo(
    () =>
      createSectionDisclosure(
        sections,
        platform,
        () => toast.error(translate("saveFailed")),
        vibrate,
      ),
    [sections, platform, toast, translate, vibrate],
  );
  const tree = useMemo<SidebarTree>(
    () => ({
      groupRows,
      hold,
      taskKeys,
      agents,
      activityIndex,
      pinnedWorkspaces,
      workspaces: workspaceIndex,
      view,
      presentation,
      disclosure,
      conversations,
      projectAliases,
      editProjectAlias,
      showWorkspaceMenu,
    }),
    [
      groupRows,
      hold,
      taskKeys,
      agents,
      activityIndex,
      pinnedWorkspaces,
      workspaceIndex,
      view,
      presentation,
      disclosure,
      conversations,
      projectAliases,
      editProjectAlias,
      showWorkspaceMenu,
    ],
  );
  return (
    <>
      <ScrollView
        {...scrollEvents}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        testID="plan-a-sidebar"
      >
        <Heading label={translate("workspaces")} presentation={presentation} />
        <TaskShelf tree={tree} dark={dark} lists={lists} recent={recent} hostIcons={hostIcons} />
        {hosts.map((host) => {
          const icon = hostIcons[host.serverId] ?? "Server";
          return (
            <HostEffectContext.Provider key={host.serverId} value={hostIconEffects[icon]}>
              <HostSection
                host={host}
                kind={hostKinds[host.serverId] ?? "genericHost"}
                icon={icon}
                projects={projectIndex.get(host.serverId)}
                tree={tree}
              />
            </HostEffectContext.Provider>
          );
        })}
        {empty ? (
          <Text style={presentation.themed.empty}>{translate("empty")}</Text>
        ) : null}
      </ScrollView>
      {menu?.kind === "project" ? (
        <NameDialog
          key={menu.key}
          initialTitle={menu.alias}
          projectName={menu.name}
          colors={colors}
          onSave={(alias) => setProjectAlias(menu.key, alias)}
          close={closeMenu}
        />
      ) : null}
      {menu?.kind === "conversation" ? (
        <ConversationMenu
          key={menu.task.reference.key}
          openAgent={view.navigation.openAgent}
          selection={menu}
          colors={colors}
          emphasis={
            notebook ? notebookMenuEmphasis : (dark ? taskColors.dark : taskColors.light).emphasis
          }
          pinned={lists.pinnedKeys.has(taskKey(menu.task.reference))}
          inRecent={recentPosition(menu.task.reference) !== undefined}
          canEditLongTerm={
            lists.canEditLongTerm && !lists.repairs.blockedKeys.has(taskKey(menu.task.reference))
          }
          canEditRecent={
            lists.canEditRecent && !lists.repairs.blockedKeys.has(taskKey(menu.task.reference))
          }
          historyAvailable={history.has(menu.task.reference.key) && hostIndex.get(menu.task.reference.hostId)?.status === "online"}
          isConversationAvailable={isConversationAvailable}
          prefersTitle={titleNames.has(taskKey(menu.task.reference))}
          setTitlePreference={setTitlePreference}
          renameTask={lists.renameTask}
          setTask={lists.setTask}
          markArchived={markArchived}
          removeTasks={lists.removeTasks}
          close={closeMenu}
        />
      ) : null}
      {menu?.kind === "workspace" ? (
        <WorkspaceMenu
          selection={menu}
          colors={colors}
          online={hostIndex.get(menu.reference.hostId)?.status === "online"}
          tasks={lists}
          conversations={agents.get(menu.reference.key) ?? []}
          openAgent={view.navigation.openAgent}
          close={closeMenu}
        />
      ) : null}
    </>
  );
}

function HostSection({
  host,
  kind,
  icon,
  projects,
  tree,
}: {
  host: PluginHostSummary;
  kind: HostKind;
  icon: HostIcon;
  projects?: readonly ProjectRef[];
  tree: SidebarTree;
}) {
  const { t: translate } = useTranslation(messages);
  const { serverId, label, status } = host;
  const { presentation } = tree;
  const group = tree.disclosure(`host:${serverId}`);
  const pinned = tree.groupRows.get(pinnedKey(serverId));
  const unassigned = tree.groupRows.get(`unassigned:${serverId}`);
  const heading = kind === "genericHost" ? label : `${translate(kind)} · ${label}`;
  const groups = useMemo(
    () => (status === "online" ? hostActivity(tree.activityIndex, serverId) : undefined),
    [status, tree.activityIndex, serverId],
  );
  const states = useMemo(
    () => activities.filter((activity) => groups?.[activity].length),
    [groups],
  );
  const [width, setWidth] = useState(0);
  const measure = useCallback(
    (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width),
    [],
  );
  const hasRunning = states.includes("running");
  const availableWidth = width - (hasRunning ? ecgWidth - 13 : 0);
  const narrow =
    (width > 0 && availableWidth < 246) ||
    states.includes("failed") ||
    states.includes("needs_input");
  const stacked =
    width > 0 && (hasRunning || states.length >= 2) && availableWidth < 132 + 46 * states.length;
  return (
    <View
      testID={`plan-a-host-group-${serverId}`}
      style={presentation.themed.hostGroup}
      onLayout={measure}
    >
      <GroupHeading
        label={heading}
        disclosure={group}
        presentation={presentation}
        icon={icon}
        states={states}
        groups={groups}
        stacked={stacked}
        secondary={
          status === "online"
            ? undefined
            : translate(status === "connecting" ? "connecting" : "offline")
        }
        testID={`plan-a-host-${serverId}`}
      >
        {groups ? (
          <HostActivityActions
            key={group.open ? "expanded" : "collapsed"}
            label={heading}
            groups={groups}
            theme={presentation}
            compact={tree.view.layout.compact}
            narrow={narrow}
            navigation={tree.view.navigation}
            inferredInput={tree.conversations.inferredInput}
          />
        ) : null}
      </GroupHeading>
      {group.open ? (
        <>
          {pinned?.length ? (
            <Heading label={translate("pinned")} presentation={presentation} />
          ) : null}
          {pinned?.map(({ key, workspace, agent }) => (
            <WorkspaceRow key={key} reference={workspace} agentRef={agent} depth={1} tree={tree} />
          ))}
          {unassigned?.length ? (
            <Heading label={translate("unassigned")} presentation={presentation} />
          ) : null}
          {unassigned?.map(({ key, workspace, agent }) => (
            <WorkspaceRow key={key} reference={workspace} agentRef={agent} depth={1} tree={tree} />
          ))}
          {projects?.map((project) => (
            <ProjectSection key={project.key} reference={project} tree={tree} />
          ))}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingHorizontal: 8, paddingBottom: 12 },
  heading: {
    fontSize: 10.5,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    paddingStart: 8,
    paddingTop: 12,
    paddingBottom: 5,
  },
  hostGroup: { borderTopWidth: StyleSheet.hairlineWidth, marginBottom: 4, paddingTop: 3 },
  hostIcon: {
    width: 20,
    height: 20,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  groupRow: { flexDirection: "row", alignItems: "stretch" },
  stacked: { flexDirection: "column", alignItems: "stretch" },
  groupTitle: { fontSize: 11.5, lineHeight: 16, fontWeight: "600", flex: 1 },
  button: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: rowGap,
    paddingEnd: 7,
    paddingVertical: 3,
  },
  disclosureSlot: { width: disclosureSize },
  frame: {
    flexDirection: "row",
    alignItems: "stretch",
    overflow: "hidden",
    borderRadius: rowRadius,
  },
  accent: {
    position: "absolute",
    start: 0,
    top: 3,
    bottom: 3,
    width: 2,
    borderRadius: 2,
    zIndex: 1,
  },
  titleColumn: { flex: 1, minWidth: 0 },
  title: { fontSize: 12, lineHeight: 16 },
  meta: { fontSize: 10.5, lineHeight: 13 },
  status: { width: 6, height: 6, borderRadius: 3 },
  iconButton: { alignItems: "center", justifyContent: "center", borderRadius: 5 },
  empty: { marginHorizontal: 8, marginTop: 12, fontSize: 12, lineHeight: 17 },
  taskShelf: { borderWidth: 1, borderRadius: 8, overflow: "hidden", marginBottom: 8 },
  notebookShelf: { marginBottom: 10 },
  notebookTaskCard: { borderWidth: 1, borderRadius: 12, overflow: "hidden" },
  notebookTaskTitle: { fontWeight: "700", letterSpacing: 0.5, textTransform: "uppercase" },
  notebookHostTitle: { fontWeight: "700", letterSpacing: 0.45, textTransform: "uppercase" },
  divider: { borderTopWidth: 1 },
  notebookDivider: { borderTopWidth: StyleSheet.hairlineWidth, marginVertical: 6 },
  taskRows: { paddingHorizontal: 5, paddingBottom: 5, gap: 1 },
  repair: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8, paddingVertical: 6 },
  taskEmpty: { paddingHorizontal: 8, paddingVertical: 5, fontSize: 11 },
  manual: { fontSize: 10, borderWidth: 1, borderRadius: 4, paddingHorizontal: 4 },
  count: { fontSize: 11, minWidth: 18, textAlign: "right", fontVariant: ["tabular-nums"] },
});

interface SidebarStyleOptions {
  colors: PluginTheme["colors"];
  minHeight: number;
  notebook: boolean;
  pressed?: string;
}

function createThemedStyles({
  colors,
  minHeight,
  notebook,
  pressed = colors.surface2,
}: SidebarStyleOptions) {
  const frame = notebook ? { ...styles.frame, borderRadius: 8 } : styles.frame;
  const accent = notebook ? { ...styles.accent, width: 3, top: 0, bottom: 0 } : styles.accent;
  return StyleSheet.create({
    accent: { ...accent, backgroundColor: colors.accent },
    attention: { ...styles.status, backgroundColor: colors.statusSuccess },
    empty: { ...styles.empty, color: colors.foregroundMuted },
    unreadDot: {
      position: "absolute",
      top: -2,
      end: -2,
      width: 9,
      height: 9,
      borderRadius: 5,
      borderWidth: 1.5,
      borderColor: colors.surface0,
      backgroundColor: notebook ? nightNotebookFlash : colors.statusSuccess,
    },
    frame,
    groupTitle: { ...styles.groupTitle, color: colors.foreground },
    heading: { ...styles.heading, color: colors.foregroundMuted },
    hostGroup: { ...styles.hostGroup, borderColor: colors.border },
    hostTitle: {
      ...styles.groupTitle,
      ...(notebook && styles.notebookHostTitle),
      color: notebook ? colors.foreground : colors.foregroundMuted,
    },
    iconButton: { ...styles.iconButton, width: minHeight },
    manual: { ...styles.manual, borderColor: colors.border, color: colors.foregroundMuted },
    count: { ...styles.count, color: colors.foregroundMuted },
    meta: { ...styles.meta, color: colors.foregroundMuted },
    pressed: { backgroundColor: pressed },
    running: { ...styles.status, backgroundColor: colors.accent },
    selectedFrame: { ...frame, backgroundColor: colors.surface2 },
    taskEmpty: { ...styles.taskEmpty, color: colors.foregroundMuted },
    title: { ...styles.title, color: colors.foreground },
  });
}
