import type { PluginClientContext } from "@getpaseo/plugin/client";
import { messages } from "./client/messages";
import { nightNotebookTheme } from "./client/night-notebook";
import { AppearanceSettings } from "./client/settings";
import { PlanASidebar } from "./client/sidebar";

export default function contribute(client: PluginClientContext) {
  const removeView = client.addSidebarView({
    id: "plan-a",
    title: messages.message("title"),
    Component: PlanASidebar,
  });
  const removeSettings = client.addSettingsScreen({
    id: "appearance",
    title: messages.message("appearance"),
    icon: "PanelLeft",
    Component: AppearanceSettings,
  });
  const removeTheme =
    typeof client.addTheme === "function" ? client.addTheme(nightNotebookTheme) : undefined;
  return () => {
    void removeTheme?.();
    void removeSettings();
    void removeView();
  };
}
