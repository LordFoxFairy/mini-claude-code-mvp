import readline from "readline";
import { SystemMessage, HumanMessage, type BaseMessage } from "@langchain/core/messages";
import { getModel } from "../core/model";
import { toolList } from "../core/tools";
import { createSpawnTool } from "../core/agents/spawn";
import { todosTools, getTodos, getTodosPrompt, onTodosChange } from "../core/middleware/todos";
import { tasksTools, getTasks, getTasksPrompt, onTasksChange } from "../core/middleware/tasks";
import { agentLoop, type AgentHooks } from "../core/agent";
import { runContext } from "../core/context";
import { Renderer, type CheckItem } from "./renderer";

// ── System Prompt ──────────────────────────────────────────

const BASE_PROMPT = `You are a CLI coding assistant (Mini Claude Code).

Tools: Read, Write, Edit, Glob, Grep — prefer over Bash.
Bash — fallback for anything else.
Spawn — delegate sub-tasks with isolated context.
write_todos — track multi-step work (3+ steps).
write_tasks — shared task board across agents.

Working directory: ${process.cwd()}`;

function buildSystemPrompt(): string {
  return BASE_PROMPT + getTodosPrompt() + getTasksPrompt();
}

// ── 渲染器 + hooks ─────────────────────────────────────────

const renderer = new Renderer();

// 活跃的 Spawn callId 集合（用于区分主/子 agent 工具调用）
const spawnIds = new Set<string>();

/** 工具摘要 */
function toolSummary(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case "Bash": return String(args.command ?? "");
    case "Read": return String(args.file_path ?? args.path ?? "");
    case "Write": return String(args.file_path ?? args.path ?? "");
    case "Edit": return String(args.file_path ?? args.path ?? "");
    case "Glob": return String(args.pattern ?? "");
    case "Grep": return String(args.pattern ?? "");
    case "Spawn": return String(args.description ?? "");
    case "write_tasks": return `${(args.tasks as unknown[])?.length ?? 0} tasks`;
    case "write_todos": return `${(args.todos as unknown[])?.length ?? 0} todos`;
    default: return "";
  }
}

function ellipsis(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + "…" : s;
}

/** 同步 tasks/todos 到 renderer checklist */
function syncChecks() {
  const checks: CheckItem[] = [
    ...getTasks().map((t) => ({ id: t.id, content: t.content, done: t.status === "completed" })),
    ...getTodos().map((t) => ({ content: t.content, done: t.status === "completed" })),
  ];
  renderer.updateChecks(checks);
}

const hooks: AgentHooks = {
  onThinking() {
    // 子 agent thinking 时更新其状态
    const parentId = runContext.getStore();
    if (parentId && spawnIds.has(parentId)) {
      renderer.setAgentThinking(parentId);
    } else if (!spawnIds.size) {
      renderer.setStatus("Thinking...");
    }
  },

  onToolStart(name: string, callId: string, args: Record<string, unknown>) {
    const parentId = runContext.getStore();

    if (name === "Spawn") {
      // 主 agent 调 Spawn → 注册 agent 节点
      spawnIds.add(callId);
      renderer.addAgent(callId, ellipsis(String(args.description ?? ""), 60));
    } else if (parentId && spawnIds.has(parentId)) {
      // 子 agent 的内部工具调用 → 更新对应 agent 节点的当前动作
      const summary = ellipsis(toolSummary(name, args), 40);
      renderer.setAgentAction(parentId, `${name}${summary ? " " + summary : ""}`);
    } else {
      // 主 agent 的普通工具调用 → 静态日志
      const summary = ellipsis(toolSummary(name, args), 60);
      renderer.log(`  \x1b[36m▶\x1b[0m \x1b[1m${name}\x1b[0m${summary ? ` \x1b[2m${summary}\x1b[0m` : ""}`);
      renderer.setStatus(name);
    }
  },

  onToolEnd(name: string, callId: string, _result: string) {
    const parentId = runContext.getStore();

    if (name === "Spawn" && spawnIds.has(callId)) {
      // Spawn 完成
      spawnIds.delete(callId);
      renderer.removeAgent(callId);
    } else if (parentId && spawnIds.has(parentId)) {
      // 子 agent 工具完成 → 清除当前动作
      renderer.setAgentAction(parentId, null);
    } else {
      // 主 agent 工具完成 → 静态日志
      renderer.log(`  \x1b[32m✓\x1b[0m \x1b[2m${name}\x1b[0m`);
      renderer.setStatus("Thinking...");
    }
  },
};

// ── 初始化 ──────────────────────────────────────────────────

const model = getModel("default");
const spawn = createSpawnTool(hooks);
const tools = [...toolList, spawn, ...todosTools, ...tasksTools];

onTodosChange(syncChecks);
onTasksChange(syncChecks);

// ── REPL ────────────────────────────────────────────────────

const messages: BaseMessage[] = [new SystemMessage(BASE_PROMPT)];
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

let closed = false;
rl.on("close", () => { closed = true; });

const ask = (p: string) => new Promise<string>((resolve, reject) => {
  if (closed) { reject(new Error("EOF")); return; }
  rl.question(p, resolve);
});

console.log("Mini Claude Code");
console.log('Type "exit" to quit.\n');

(async () => {
  while (!closed) {
    let input: string;
    try { input = (await ask("> ")).trim(); } catch { break; }
    if (!input) continue;
    if (input === "exit" || input === "quit") { console.log("Bye!"); break; }

    messages[0] = new SystemMessage(buildSystemPrompt());
    messages.push(new HumanMessage(input));

    spawnIds.clear();
    renderer.start();
    try {
      const res = await agentLoop(messages, model, tools, hooks);
      renderer.stop();
      const text = typeof res.content === "string" ? res.content : JSON.stringify(res.content);
      console.log("\n" + text);
    } catch (e: unknown) {
      renderer.stop();
      console.error("\nError:", e instanceof Error ? e.message : String(e));
    }
  }
  rl.close();
  process.exit(0);
})();
