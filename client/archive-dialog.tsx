import { useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { PluginTheme } from "@getpaseo/plugin";
import { useTranslation } from "@getpaseo/plugin/client";
import { Modal } from "@getpaseo/plugin/client/ui";
import { messages } from "./messages";

export function ArchiveDialog({
  title,
  message,
  warning,
  failure,
  colors,
  enabled,
  archive,
  close,
}: {
  title: string;
  message: string;
  warning?: string;
  failure: string;
  colors: PluginTheme["colors"];
  enabled: boolean;
  archive(): Promise<void>;
  close(): void;
}) {
  const { t: translate } = useTranslation(messages);
  const [status, setStatus] = useState<"idle" | "archiving" | "failed">("idle");
  const archiving = status === "archiving";
  const disabled = !enabled || archiving;
  const changeOpen = useCallback(
    (open: boolean) => {
      if (!open && !archiving) close();
    },
    [archiving, close],
  );
  const submit = useCallback(async () => {
    if (disabled) return;
    setStatus("archiving");
    try {
      await archive();
      close();
    } catch {
      setStatus("failed");
    }
  }, [archive, close, disabled]);
  const themed = useMemo(
    () => ({
      text: { color: colors.foreground },
      warning: { color: colors.statusWarning },
      error: { color: colors.statusDanger },
      cancel: [styles.button, { borderColor: colors.border }, archiving && styles.disabled],
      confirm: [styles.button, { backgroundColor: colors.accent }, disabled && styles.disabled],
      confirmText: { color: colors.accentForeground },
    }),
    [archiving, colors, disabled],
  );

  return (
    <Modal title={title} open onOpenChange={changeOpen}>
      <Modal.Content>
        <Text style={themed.text}>{message}</Text>
        {warning ? <Text style={themed.warning}>{warning}</Text> : null}
        {status === "failed" ? (
          <Text accessibilityRole="alert" style={themed.error}>
            {failure}
          </Text>
        ) : null}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            disabled={archiving}
            onPress={close}
            style={themed.cancel}
          >
            <Text style={themed.text}>{translate("cancel")}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={submit}
            style={themed.confirm}
          >
            <Text style={themed.confirmText}>{translate(archiving ? "archiving" : "archive")}</Text>
          </Pressable>
        </View>
      </Modal.Content>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
