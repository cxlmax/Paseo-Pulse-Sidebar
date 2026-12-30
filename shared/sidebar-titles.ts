import { defineSettings, settingsRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const sidebarTitles = defineSettings({
  id: "sidebar-titles",
  scope: "host",
  version: 1,
  schema: z.object({
    names: z.record(z.string(), z.string()).default({}),
    previews: z.record(z.string(), z.boolean()).default({}),
    projectAliases: z.record(z.string(), z.string()).default({}),
  }),
});

export type TitlePreferences = z.output<typeof sidebarTitles.schema>;
export const titleRpc = settingsRpc(sidebarTitles.id);
