import { ToolMessage } from "@langchain/core/messages";
import type { BaseMessage, AIMessage } from "@langchain/core/messages";
import type { ChatOpenAI } from "@langchain/openai";
import type { StructuredToolInterface } from "@langchain/core/tools";
import { runContext } from "./context";

export interface AgentHooks {
  onToolStart?(name: string, callId: string, args: Record<string, unknown>): void;
  onToolEnd?(name: string, callId: string, result: string): void;
  onThinking?(): void;
}

export async function agentLoop(
  messages: BaseMessage[],
  model: ChatOpenAI,
  tools: StructuredToolInterface[],
  hooks?: AgentHooks,
): Promise<AIMessage> {
  const toolMap = new Map(tools.map((t) => [t.name, t]));
  const bound = model.bindTools(tools);

  while (true) {
    hooks?.onThinking?.();
    const res = (await bound.invoke(messages)) as AIMessage;
    messages.push(res);

    if (!res.tool_calls?.length) return res;

    const results = await Promise.all(
      res.tool_calls.map(async (tc) => {
        const fn = toolMap.get(tc.name);
        if (!fn) {
          return new ToolMessage({ tool_call_id: tc.id!, content: `Error: unknown tool "${tc.name}"` });
        }
        hooks?.onToolStart?.(tc.name, tc.id!, tc.args as Record<string, unknown>);
        // 在当前 callId 上下文中执行工具，子工具可通过 runContext 识别父级
        const out = await runContext.run(tc.id!, () => fn.invoke(tc.args));
        const content = typeof out === "string" ? out : JSON.stringify(out);
        hooks?.onToolEnd?.(tc.name, tc.id!, content);
        return new ToolMessage({ tool_call_id: tc.id!, content });
      }),
    );

    messages.push(...results);
  }
}
