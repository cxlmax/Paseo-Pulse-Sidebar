import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { PluginTheme } from "@getpaseo/plugin";
import {
  getPaseoClient,
  useAgents,
  usePaseo,
  useTranslation,
  type AgentRef,
  type WorkspaceRef,
} from "@getpaseo/plugin/client";
import { Modal, SettingsCard, SettingsSelect, TextInput } from "@getpaseo/plugin/client/ui";
import { messages } from "./messages";

async function loadProviders(hostId: string, directory: string) {
  const { entries } = await getPaseoClient(hostId).providers.waitForReady({
    cwd: directory,
    timeoutMs: 20_000,
  });
  return entries.flatMap((entry) => {
    if (!entry.enabled || entry.status !== "ready") return [];
    const models = (entry.models ?? [])
      .filter((model) => model.isSelectable !== false)
      .map((model) => ({ label: model.label, value: model.id, isDefault: model.isDefault }));
    return models.length
      ? [{ label: entry.label ?? entry.provider, value: entry.provider, models }]
      : [];
  });
}

type Providers = Awaited<ReturnType<typeof loadProviders>>;
type Catalog = { status: "loading" | "failed" } | { status: "ready"; providers: Providers };

type Creation = { status: "idle" | "creating" | "failed" } | { status: "created"; id: string };

interface ModelSelection {
  provider: string;
  model?: string;
}

const noProviders: Providers = [];
const submitLabels = {
  idle: "createConversation",
  creating: "creatingConversation",
  failed: "createConversation",
  created: "openingConversation",
} as const;

function catalogHint(enabled: boolean, catalog: Catalog) {
  if (!enabled) return "conversationWorkspaceUnavailable";
  if (catalog.status === "loading") return "loadingConversationModels";
  if (catalog.status === "failed") return "conversationModelsFailed";
  if (catalog.status === "ready" && !catalog.providers.length) return "noConversationModels";
  return null;
}

function resolveModel(providers: Providers, selected: ModelSelection | null) {
  const provider = providers.find((choice) => choice.value === selected?.provider) ?? providers[0];
  if (!provider) return null;
  const model =
    provider.models.find((choice) => choice.value === selected?.model) ??
    provider.models.find((choice) => choice.isDefault) ??
    provider.models[0];
  return model ? { provider, model } : null;
}

interface CatalogTarget {
  hostId: string;
  directory: string;
  enabled: boolean;
}

function useProviderCatalog({ hostId, directory, enabled }: CatalogTarget) {
  const [catalog, setCatalog] = useState<Catalog>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    async function refresh() {
      try {
        const providers = await loadProviders(hostId, directory);
        if (active) setCatalog({ status: "ready", providers });
      } catch {
        if (active) setCatalog({ status: "failed" });
      }
    }
    void refresh();
    return () => {
      active = false;
    };
  }, [attempt, directory, enabled, hostId]);

  const retry = useCallback(() => {
    setCatalog({ status: "loading" });
    setAttempt((previous) => previous + 1);
  }, []);
  return { catalog, retry };
}

export function NewConversationDialog({
  reference,
  title,
  directory,
  hostLabel,
  colors,
  enabled,
  openAgent,
  close,
}: {
  reference: WorkspaceRef;
  title: string;
  directory: string;
  hostLabel: string;
  colors: PluginTheme["colors"];
  enabled: boolean;
  openAgent(reference: AgentRef): void;
  close(): void;
}) {
  const { t: translate } = useTranslation(messages);
  const paseo = usePaseo();
  const { catalog, retry } = useProviderCatalog({ hostId: reference.hostId, directory, enabled });
  const [conversationTitle, setConversationTitle] = useState("");
  const [selected, setSelected] = useState<ModelSelection | null>(null);
  const [creation, setCreation] = useState<Creation>({ status: "idle" });
  const submitted = useRef(false);
  const creating = creation.status === "creating";
  const createdId = creation.status === "created" ? creation.id : null;
  const [createdAgent] = useAgents({
    hosts: [reference.hostId],
    where: (agent) => agent.id === createdId && agent.workspace.key === reference.key,
  });

  useEffect(() => {
    if (!createdAgent) return;
    close();
    openAgent(createdAgent);
  }, [close, createdAgent, openAgent]);

  const providers = catalog.status === "ready" ? catalog.providers : noProviders;
  const choice = useMemo(() => resolveModel(providers, selected), [providers, selected]);
  const locked = !enabled || creating || createdId !== null;
  const disabled = locked || !choice;
  const canRetry = enabled && catalog.status !== "loading" && !choice;
  const chooseProvider = useCallback((provider: string) => {
    setSelected({ provider });
  }, []);
  const chooseModel = useCallback(
    (model: string) => {
      if (choice) setSelected({ provider: choice.provider.value, model });
    },
    [choice],
  );
  const changeOpen = useCallback(
    (open: boolean) => {
      if (!open && (!submitted.current || createdId)) close();
    },
    [close, createdId],
  );
  const submit = useCallback(async () => {
    if (locked || !choice || submitted.current) return;
    submitted.current = true;
    setCreation({ status: "creating" });
    try {
      const { provider, model } = choice;
      const agent = await paseo.workspaces.ref(reference).agents.create({
        config: { provider: `${provider.value}/${model.value}` },
        title: conversationTitle.trim() || undefined,
      });
      setCreation({ status: "created", id: agent.id });
    } catch {
      submitted.current = false;
      setCreation({ status: "failed" });
    }
  }, [choice, conversationTitle, locked, paseo, reference]);

  const hint = catalogHint(enabled, catalog);
  const titleLabel = translate("optionalConversationTitle");
  const themed = useMemo(
    () => ({
      text: { color: colors.foreground },
      muted: { color: colors.foregroundMuted },
      input: [styles.input, { color: colors.foreground, borderColor: colors.border }],
      error: { color: colors.statusDanger },
      retry: [styles.button, { borderColor: colors.border }],
      cancel: [styles.button, { borderColor: colors.border }, creating && styles.disabled],
      confirm: [styles.button, { backgroundColor: colors.accent }, disabled && styles.disabled],
      confirmText: { color: colors.accentForeground },
    }),
    [colors, creating, disabled],
  );

  return (
    <Modal title={translate("newConversation")} open onOpenChange={changeOpen}>
      <Modal.Content>
        <Text style={themed.text}>
          {translate("conversationTarget", { workspace: title, host: hostLabel })}
        </Text>
        <Text selectable style={themed.muted}>
          {directory}
        </Text>
        <View style={styles.titleField}>
          <Text style={themed.text}>{titleLabel}</Text>
          <TextInput
            accessibilityLabel={titleLabel}
            placeholder={translate("defaultConversationTitleHint")}
            placeholderTextColor={colors.foregroundMuted}
            value={conversationTitle}
            onChangeText={setConversationTitle}
            editable={!locked}
            maxLength={200}
            style={themed.input}
          />
        </View>
        {hint ? <Text style={themed.muted}>{translate(hint)}</Text> : null}
        {canRetry ? (
          <Pressable accessibilityRole="button" style={themed.retry} onPress={retry}>
            <Text style={themed.text}>{translate("retry")}</Text>
          </Pressable>
        ) : null}
        {choice ? (
          <SettingsCard>
            <SettingsSelect
              label={translate("conversationProvider")}
              value={choice.provider.value}
              options={providers}
              onValueChange={chooseProvider}
              disabled={locked}
            />
            <SettingsSelect
              label={translate("conversationModel")}
              value={choice.model.value}
              options={choice.provider.models}
              onValueChange={chooseModel}
              disabled={locked}
            />
          </SettingsCard>
        ) : null}
        {creation.status === "failed" ? (
          <Text accessibilityRole="alert" style={themed.error}>
            {translate("createConversationFailed")}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            disabled={creating}
            style={themed.cancel}
            onPress={close}
          >
            <Text style={themed.text}>{translate("cancel")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            style={themed.confirm}
            onPress={submit}
          >
            <Text style={themed.confirmText}>{translate(submitLabels[creation.status])}</Text>
          </Pressable>
        </View>
      </Modal.Content>
    </Modal>
  );
}

const styles = StyleSheet.create({
  titleField: { gap: 6 },
  input: { minHeight: 42, borderRadius: 6, borderWidth: 1, paddingHorizontal: 12 },
  actions: { flexDirection: "row", gap: 8 },
  button: {
    flexGrow: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "transparent",
    paddingHorizontal: 8,
  },
  disabled: { opacity: 0.5 },
});
