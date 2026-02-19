import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";
import { getModel } from "../model";
import { allTools } from "../tools";
import { agentLoop, type AgentHooks } from "../agent";
import { tasksTools } from "../middleware/tasks";

/**
 * Spawn — 独立上下文的子 agent。
 * 共享全局 Tasks（同一块内存），隔离 messages。
 */
export function createSpawnTool(hooks?: AgentHooks) {
  return tool(
    async ({ description, tools: names }): Promise<string> => {
      const sub = names.map((n) => allTools[n]).filter(Boolean);
      if (!sub.length) return "Error: no valid tools. Available: " + Object.keys(allTools).join(", ");

      const res = await agentLoop(
        [
          new SystemMessage("You are a sub-agent. Complete the task concisely."),
          new HumanMessage(description),
        ],
        getModel("default"),
        [...sub, ...tasksTools],
        hooks
      );
      return typeof res.content === "string" ? res.content : JSON.stringify(res.content);
    },
    {
      name: "Spawn",
      description: "Spawn a sub-agent with isolated context. It shares the global task board but has its own message history.",
      schema: z.object({
        description: z.string().describe("What the sub-agent should do"),
        tools: z.array(z.string()).describe("Tool names, e.g. ['Bash','Read','Glob']"),
      }),
    }
  );
}
