import type { PluginServerContext } from "@getpaseo/plugin/server";
import { openExplorer } from "./server/open-explorer";
import { openExplorerRpc } from "./shared/explorer";
import { sharedRecentTasks } from "./shared/recent-tasks";
import { sidebarTitles } from "./shared/sidebar-titles";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(sharedRecentTasks);
  server.registerSettings(sidebarTitles);
  server.handle(openExplorerRpc, openExplorer);
  return () => {};
}
