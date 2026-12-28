import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, type PressableStateCallbackType } from "react-native";
import {
  useAgent,
  useTranslation,
  useWorkspace,
  type AgentRef,
  type WorkspaceRef,
  type PluginSidebarViewProps,
} from "@getpaseo/plugin/client";
import { FlatList, Icon, Modal } from "@getpaseo/plugin/client/ui";
import {
  activities,
  countLabel,
  indicatorLabels,
  type Activity,
  type ActivityRef,
  type HostActivity,
} from "./activity-summary";
import { messages } from "./messages";
import { RunningIndicator, type RunningTheme } from "./running-indicator";

const emptyItems: readonly ActivityRef[] = [];
const icons = {
  running: "Activity",
  waiting: "Clock3",
  attention: "Mail",
  needs_input: "TriangleAlert",
  failed: "CircleAlert",
};

interface ActivityTheme extends RunningTheme {
  flashColor?: string;
}

export function activityColor(
  activity: Activity | undefined,
  { colors, flashColor }: ActivityTheme,
) {
  if (activity === "running") return colors.accent;
  if (activity === "attention") return flashColor ?? colors.statusSuccess;
  if (activity === "needs_input") return colors.statusWarning;
  if (activity === "failed") return colors.statusDanger;
  return colors.foregroundMuted;
}

export function ActivitySymbol({ activity, theme }: { activity: Activity; theme: ActivityTheme }) {
  return <Icon name={icons[activity]} size={14} color={activityColor(activity, theme)} />;
}

function ActivityButton({
  activity,
  count,
  label,
  theme,
  select,
  compact,
}: {
  activity: Activity;
  count: number;
  label: string;
  theme: ActivityTheme;
  select(activity: Activity): void;
  compact: boolean;
}) {
  const color = activityColor(count > 0 ? activity : undefined, theme);
  const numberStyle = useMemo(() => [styles.number, { color }], [color]);
  const buttonStyle = useCallback(
    ({ pressed }: PressableStateCallbackType) => [
      styles.button,
      compact && styles.touch,
      pressed && styles.pressed,
    ],
    [compact],
  );
  const show = useCallback(() => select(activity), [activity, select]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={!count}
      onPress={show}
      style={buttonStyle}
      testID={`plan-a-host-${activity}-button`}
    >
      {activity === "running" && count > 0 ? (
        <RunningIndicator count={count} scope="host" theme={theme} />
      ) : (
        <Icon name={icons[activity]} size={13} color={color} />
      )}
      <Text numberOfLines={1} testID={`plan-a-host-${activity}-count`} style={numberStyle}>
        {countLabel(count)}
      </Text>
    </Pressable>
  );
}

interface ItemProps<Reference extends ActivityRef> {
  reference: Reference;
  theme: ActivityTheme;
  open(reference: ActivityRef): void;
}

function AgentItem(props: ItemProps<AgentRef> & { inferred: boolean }) {
  const agent = useAgent(props.reference, ({ title, cwd }) => ({ title, cwd }));
  const { t: translate } = useTranslation(messages);
  if (!agent) return null;
  return (
    <ActivityItem
      {...props}
      title={agent.title?.trim() || translate("untitled")}
      path={props.inferred ? translate("inferredInput") : agent.cwd}
    />
  );
}

function WorkspaceItem(props: ItemProps<WorkspaceRef>) {
  const workspace = useWorkspace(props.reference, ({ title, name, indicator }) => ({ title: title?.trim() || name, indicator }));
  const { t: translate } = useTranslation(messages);
  if (workspace === null) return null;
  const path = translate(workspace.indicator === "waiting" ? "waiting" : "workspaceInput");
  return <ActivityItem {...props} title={workspace.title} path={path} />;
}

function ActivityItem({
  reference,
  theme,
  open,
  title,
  path,
}: ItemProps<ActivityRef> & { title: string; path: string }) {
  const onPress = useCallback(() => open(reference), [open, reference]);
  const { colors } = theme;
  const titleStyle = useMemo(() => [styles.title, { color: colors.foreground }], [colors]);
  const pathStyle = useMemo(() => [styles.path, { color: colors.foregroundMuted }], [colors]);
  const rowStyle = useCallback(
    ({ pressed }: PressableStateCallbackType) => [
      styles.row,
      { backgroundColor: pressed ? colors.surface2 : colors.surface1 },
    ],
    [colors],
  );
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={rowStyle}
      testID={`plan-a-activity-item-${reference.key}`}
    >
      <Text style={titleStyle} numberOfLines={2}>
        {title}
      </Text>
      <Text style={pathStyle} numberOfLines={1} ellipsizeMode="head">
        {path}
      </Text>
    </Pressable>
  );
}

function itemKey(reference: ActivityRef) {
  return `${reference.kind}:${reference.key}`;
}

export function HostActivityActions({
  label,
  groups,
  theme,
  navigation,
  inferredInput,
  compact,
  narrow,
}: {
  label: string;
  groups: HostActivity;
  theme: ActivityTheme;
  navigation: PluginSidebarViewProps["navigation"];
  inferredInput: ReadonlySet<string>;
  compact: boolean;
  narrow: boolean;
}) {
  const { t: translate } = useTranslation(messages);
  const [selected, select] = useState<Activity | null>(null);
  const onOpenChange = useCallback((open: boolean) => {
    if (!open) select(null);
  }, []);
  const open = useCallback(
    (reference: ActivityRef) => {
      select(null);
      if (reference.kind === "workspace") navigation.openWorkspace(reference);
      else navigation.openAgent(reference);
    },
    [navigation],
  );
  const renderItem = useCallback(
    ({ item }: { item: ActivityRef }) =>
      item.kind === "agent" ? (
        <AgentItem
          reference={item}
          open={open}
          theme={theme}
          inferred={inferredInput.has(item.key)}
        />
      ) : (
        <WorkspaceItem reference={item} open={open} theme={theme} />
      ),
    [inferredInput, open, theme],
  );
  const items = selected ? groups[selected] : emptyItems;
  const virtual = items.length > 24;
  useEffect(() => {
    if (selected && !items.length) select(null);
  }, [items.length, selected]);
  const title = (activity: Activity) =>
    translate("activityList", {
      host: label,
      status: translate(indicatorLabels[activity]),
      count: groups[activity].length,
    });
  return (
    <>
      <View style={styles.actions}>
        {activities.map((activity) => {
          const count = groups[activity].length;
          if (!count && (narrow || activity === "waiting" || activity === "needs_input" || activity === "failed"))
            return null;
          return (
            <ActivityButton
              key={activity}
              activity={activity}
              count={count}
              theme={theme}
              label={title(activity)}
              select={select}
              compact={compact}
            />
          );
        })}
      </View>
      {selected && items.length > 0 ? (
        <Modal title={title(selected)} open onOpenChange={onOpenChange}>
          <Modal.Content
            scrollable={!virtual}
            contentContainerStyle={virtual ? styles.body : styles.list}
          >
            {virtual ? (
              <FlatList
                testID="plan-a-activity-list"
                data={items}
                keyExtractor={itemKey}
                renderItem={renderItem}
                contentContainerStyle={styles.list}
                initialNumToRender={12}
                windowSize={3}
              />
            ) : (
              items.map((item) => <View key={itemKey(item)}>{renderItem({ item })}</View>)
            )}
          </Modal.Content>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  actions: {
    flexDirection: "row",
    alignItems: "stretch",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    maxWidth: "100%",
  },
  body: { flex: 1, padding: 0 },
  button: {
    minWidth: 33,
    paddingHorizontal: 4,
    gap: 3,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  touch: { minWidth: 40, minHeight: 40 },
  pressed: { opacity: 0.55 },
  number: { fontSize: 11.5, lineHeight: 16, fontWeight: "600", fontVariant: ["tabular-nums"] },
  list: { gap: 6, padding: 12 },
  row: {
    minHeight: 52,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: "center",
    gap: 2,
  },
  title: { fontSize: 14, fontWeight: "600" },
  path: { fontSize: 12 },
});
