import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const openExplorerRpc = defineRpc({
  name: "conversation.explorer",
  input: z.object({
    hostId: z.string().min(1).max(256),
    agentId: z.string().min(1).max(256),
  }),
  output: z.object({ opened: z.boolean() }),
});
