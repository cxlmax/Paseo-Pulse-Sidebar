import type { PluginSvgIcon, PluginTheme, PluginThemeContribution } from "@getpaseo/plugin";
import type { PluginMessage } from "@getpaseo/plugin/client";
import { messages } from "./messages";

export const nightNotebookTheme = {
  id: "night-notebook",
  name: messages.message("nightNotebook"),
  appearance: "dark",
  colors: {
    background: "#171c27",
    foreground: "#f3e7db",
    raised: "#252b3b",
    control: "#332c43",
    border: "#556079",
    accent: "#d7a5f5",
    mutedForeground: "#afbdd5",
    ring: "#ad9acb",
    sidebar: "#131923",
    sidebarHover: "#292537",
    sidebarSelected: "#382c46",
    surface3: "#2a2f40",
    surface4: "#433a55",
    foregroundExtraMuted: "#a0aec7",
  },
} satisfies PluginThemeContribution<PluginMessage>;

export function isNightNotebook(colors: PluginTheme["colors"]): boolean {
  const { background, accent } = nightNotebookTheme.colors;
  return colors.surface0 === background && colors.accent === accent;
}

export const nightNotebookTasks = {
  longTerm: {
    background: "#34291c",
    pressed: "#463720",
    border: "#ac7d49",
    title: "#f4d19b",
  },
  recent: {
    background: "#1b302e",
    pressed: "#25413a",
    border: "#609381",
    title: "#b8e0c7",
  },
  latest: {
    background: "#30263f",
    pressed: "#403153",
    border: "#9072b3",
    title: "#decbfa",
  },
};

export const nightNotebookFlash = "#cb756d";

export const nightNotebookStickers = {
  longTerm: {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <path d="m11 15.7-4.1 5.7" stroke="#f5dec9" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M14.8 3.9c2.7 1.3 4.3 3.4 3.4 4.5-.5.6-1.4.8-2.5.6l-1.5 3c1.3 1.2 1.6 2.6.7 3.5-.8.9-3.4.6-5.6-.8-2.1-1.3-3.3-3.2-2.4-4.2.6-.7 1.9-.8 3.3-.4l1.8-3c-.9-1-1-2.1-.5-2.8.6-.9 1.9-.9 3.3-.4Z" fill="#d8817b" stroke="#f5dec9" stroke-width="1.4" stroke-linejoin="round"/>
    </svg>`,
  },
  recent: {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <path d="M6.1 10.6 8 4.7m3.6 8.7 6.6-6.8m-4 11.4 6.5-2.5" fill="none" stroke="#a8e3bc" stroke-width="2.1" stroke-linecap="round"/>
    </svg>`,
  },
  latest: {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <path d="M5 4.5h14a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-7l-5 3v-3H5A2.5 2.5 0 0 1 2.5 15V7A2.5 2.5 0 0 1 5 4.5Z" fill="#8561aa" stroke="#e3cbff" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M7.5 11h.1m4.4 0h.1m4.4 0h.1" stroke="#f4eaff" stroke-width="2.4" stroke-linecap="round"/>
    </svg>`,
  },
  unread: {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <path d="M12 2.8c.8 5.7 2.1 7.1 8.6 9.1-6.5 1.2-7.7 3.1-8.6 9.3-1.5-6.2-2.9-7.8-8.9-9.3 6.1-1.7 7.5-3.5 8.9-9.1Z" fill="#ff967f" stroke="#ffc2a8" stroke-width="1.1" stroke-linejoin="round"/>
    </svg>`,
  },
} satisfies Record<string, PluginSvgIcon>;
