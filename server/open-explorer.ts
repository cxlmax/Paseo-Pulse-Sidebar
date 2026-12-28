import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import path from "node:path";
import type { PluginHandlerContext } from "@getpaseo/plugin/server";
import type { z } from "zod";
import type { openExplorerRpc } from "../shared/explorer";

export async function openExplorer(
  { hostId, agentId }: z.output<typeof openExplorerRpc.input>,
  { paseo }: PluginHandlerContext,
) {
  const { self } = await paseo.hosts.list();
  if (process.platform !== "win32" || self.serverId !== hostId) return { opened: false };
  const current = await paseo.agents.ref(agentId).refresh();
  const agent = current?.agent;
  const directory = agent?.cwd;
  if (agent?.id !== agentId || agent.archivedAt || !directory ||
      !/^[a-z]:[\\/]/i.test(directory) || !(await stat(directory)).isDirectory()) {
    throw new Error("Project directory unavailable");
  }
  const explorer = path.join(process.env.SystemRoot || "C:\\Windows", "explorer.exe");
  await new Promise<void>((resolve, reject) => {
    const child = spawn(explorer, [path.normalize(directory)], { stdio: "ignore" });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
  return { opened: true };
}
