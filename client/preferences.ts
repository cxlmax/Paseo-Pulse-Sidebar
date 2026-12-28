import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { legacyRecentMove, longTermTaskSchema } from "../shared/recent-tasks";

export const densities = ["compact", "standard", "relaxed"] as const;
export const darkFlashLevels = ["25", "35", "42"] as const;
export const lightFlashLevels = ["14", "22", "28"] as const;
export const hostKinds = ["genericHost", "local", "ssh"] as const;
export const motionRates = ["slow", "normal", "fast", "off"] as const;
export const cradleThresholds = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "off"] as const;
export type MotionRate = (typeof motionRates)[number];
const stickerNames = [
  "Planet",
  "Journal",
  "Headphones",
  "Whale",
  "Arcade",
  "Sprout",
  "Cat",
  "Camera",
  "Camp",
] as const;
export type HostSticker = (typeof stickerNames)[number];
export const hostIconNames = [
  ...stickerNames,
  "Server",
  "Cloud",
  "Database",
  "Box",
  "Globe",
  "RadioTower",
  "Container",
  "Workflow",
  "Monitor",
  "Laptop",
  "Cpu",
  "HardDrive",
  "Network",
  "Terminal",
  "Router",
  "Cable",
] as const;
export type HostIcon = (typeof hostIconNames)[number];
const stickerEffects = {
  Planet: "orbit",
  Journal: "pages",
  Headphones: "equalizer",
  Whale: "bubbles",
  Arcade: "hearts",
  Sprout: "sprouts",
  Cat: "paws",
  Camera: "film",
  Camp: "flames",
} as const satisfies Record<HostSticker, string>;
export type HostEffect = (typeof stickerEffects)[HostSticker];
export const hostIconEffects: Record<HostIcon, HostEffect> = {
  ...stickerEffects,
  Server: "orbit",
  Cloud: "orbit",
  Database: "pages",
  Box: "pages",
  Globe: "orbit",
  RadioTower: "equalizer",
  Container: "pages",
  Workflow: "equalizer",
  Monitor: "equalizer",
  Laptop: "pages",
  Cpu: "equalizer",
  HardDrive: "pages",
  Network: "orbit",
  Terminal: "pages",
  Router: "orbit",
  Cable: "equalizer",
};

const appearanceSchema = z.object({
  density: z.enum(densities).default("standard"),
  darkFlash: z.enum(darkFlashLevels).default("35"),
  lightFlash: z.enum(lightFlashLevels).default("22"),
  hostKinds: z.record(z.string(), z.enum(hostKinds)).default({}),
  fixedIcons: z.record(z.string(), z.enum(hostIconNames)).default({}),
  assignedIcons: z.record(z.string(), z.enum(stickerNames)).default({}),
  sweepRate: z.enum(motionRates).default("normal"),
  cradleThreshold: z.enum(cradleThresholds).default("2"),
  flashRate: z.enum(motionRates).default("normal"),
  vibrate: z.boolean().default(true),
});

export type Appearance = z.output<typeof appearanceSchema>;
export type HostKind = (typeof hostKinds)[number];

export const appearance = defineSettings({
  id: "appearance",
  scope: "device",
  version: 1,
  schema: appearanceSchema,
});

export const defaultAppearance = appearanceSchema.parse({});

export const expandedSections = defineSettings({
  id: "expanded-sections",
  scope: "device",
  version: 1,
  schema: z.record(z.string(), z.boolean()).default({}),
});


export type LongTermTask = z.output<typeof longTermTaskSchema>;

const taskListsSchema = z.object({
  tasks: z.array(longTermTaskSchema).default([]),
  recentMoves: z.array(legacyRecentMove).default([]),
});

export type TaskLists = z.output<typeof taskListsSchema>;

export const longTermTasks = defineSettings({
  id: "long-term-tasks",
  scope: "device",
  version: 1,
  schema: taskListsSchema,
});

export const rowHeights = { compact: 28, standard: 34, relaxed: 40 } as const;

interface HostIconAssignment extends Pick<Appearance, "assignedIcons" | "fixedIcons"> {
  hostIds: readonly string[];
  random?: () => number;
}

export function assignHostIcons({
  hostIds,
  assignedIcons,
  fixedIcons,
  random = Math.random,
}: HostIconAssignment) {
  const usage = new Map<HostEffect, number>();
  const uses = (icon: HostIcon) => usage.get(hostIconEffects[icon]) ?? 0;
  const record = (icon: HostIcon) => usage.set(hostIconEffects[icon], uses(icon) + 1);
  const missing: string[] = [];
  for (const id of hostIds) {
    const icon = fixedIcons[id] ?? assignedIcons[id];
    if (icon) record(icon);
    else missing.push(id);
  }
  if (!missing.length) return assignedIcons;
  const result = { ...assignedIcons };
  for (const id of missing) {
    const minimum = Math.min(...stickerNames.map(uses));
    const choices = stickerNames.filter((icon) => uses(icon) === minimum);
    const selected = choices[Math.floor(random() * choices.length)];
    result[id] = selected;
    record(selected);
  }
  return result;
}
