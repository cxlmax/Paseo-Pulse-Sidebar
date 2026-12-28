import { Vibration } from "react-native";
import type { PluginSidebarViewProps, SettingsState } from "@getpaseo/plugin/client";
import type { expandedSections } from "./preferences";

export interface Disclosure {
  open: boolean;
  disabled: boolean;
  toggle(): Promise<void>;
}

export type DisclosureFor = (key: string, initial?: boolean) => Disclosure;

export function createSectionDisclosure(
  settings: SettingsState<typeof expandedSections.schema>,
  platform: PluginSidebarViewProps["layout"]["platform"],
  onSaveFailed: () => void,
  vibrate = true,
): DisclosureFor {
  return (key, initial = true) => {
    const open = (settings.status === "ready" ? settings.values[key] : undefined) ?? initial;
    const disabled = settings.status !== "ready" || settings.saving;
    return {
      open,
      disabled,
      async toggle() {
        if (disabled) return;
        const saved = await settings.save({ ...settings.values, [key]: !open }, settings.revision).catch(() => false);
        if (!saved) onSaveFailed();
        else if (platform === "android" && vibrate) Vibration.vibrate(18);
      },
    };
  };
}
