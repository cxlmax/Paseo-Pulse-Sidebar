import { useCallback, useMemo, useState, type ElementRef } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { PluginTheme } from "@getpaseo/plugin";
import { useTranslation } from "@getpaseo/plugin/client";
import { Modal, TextInput } from "@getpaseo/plugin/client/ui";
import { messages } from "./messages";

type Draft = { title: string } & ({ status: "editing"; failed: boolean } | { status: "saving" });

interface ConversationRenameProps {
  initialTitle: string;
  colors: PluginTheme["colors"];
  rename(title: string): Promise<void>;
  close(): void;
}

export function ConversationRename({
  initialTitle,
  colors,
  rename,
  close,
}: ConversationRenameProps) {
  const { t: translate } = useTranslation(messages);
  const [draft, setDraft] = useState<Draft>({
    status: "editing",
    title: initialTitle,
    failed: false,
  });
  const title = draft.title.trim();
  const saving = draft.status === "saving";
  const disabled = saving || !title || title === initialTitle.trim();
  const focusOnWeb = useCallback((input: ElementRef<typeof TextInput> | null) => {
    if (!input || Platform.OS !== "web") return;
    const frame = requestAnimationFrame(() => input.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  const changeTitle = useCallback((value: string) => {
    setDraft({ status: "editing", title: value, failed: false });
  }, []);
  const changeOpen = useCallback(
    (open: boolean) => {
      if (!open && !saving) close();
    },
    [close, saving],
  );
  const submit = useCallback(async () => {
    if (disabled) return;
    setDraft({ status: "saving", title: draft.title });
    try {
      await rename(title);
      close();
    } catch {
      setDraft({ status: "editing", title: draft.title, failed: true });
    }
  }, [close, disabled, draft.title, rename, title]);
  const themed = useMemo(
    () => ({
      input: [styles.input, { color: colors.foreground, borderColor: colors.border }],
      error: { color: colors.statusDanger },
      cancel: [styles.button, { borderColor: colors.border }, saving && styles.disabled],
      cancelText: { color: colors.foreground },
      submit: [styles.button, { backgroundColor: colors.accent }, disabled && styles.disabled],
      submitText: { color: colors.accentForeground },
    }),
    [colors, disabled, saving],
  );

  return (
    <Modal title={translate("renameConversation")} open onOpenChange={changeOpen}>
      <Modal.Content>
        <TextInput
          ref={focusOnWeb}
          accessibilityLabel={translate("conversationTitle")}
          value={draft.title}
          onChangeText={changeTitle}
          onSubmitEditing={submit}
          autoFocus={Platform.OS !== "web"}
          selectTextOnFocus
          returnKeyType="done"
          editable={!saving}
          maxLength={200}
          style={themed.input}
        />
        {draft.status === "editing" && draft.failed ? (
          <Text accessibilityRole="alert" style={themed.error}>
            {translate("renameFailed")}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={close}
            disabled={saving}
            style={themed.cancel}
          >
            <Text style={themed.cancelText}>{translate("cancel")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={submit}
            disabled={disabled}
            style={themed.submit}
          >
            <Text style={themed.submitText}>{translate(saving ? "renaming" : "rename")}</Text>
          </Pressable>
        </View>
      </Modal.Content>
    </Modal>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 42, borderRadius: 6, borderWidth: 1, paddingHorizontal: 12 },
  actions: { flexDirection: "row", gap: 8 },
  button: {
    flex: 1,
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
