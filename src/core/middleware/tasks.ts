import { tool } from "@langchain/core/tools";
import { z } from "zod";

export interface Task {
  id: number;
  content: string;
  status: "pending" | "in_progress" | "completed";
}

// ── 全局状态 + 简易 mutex ───────────────────────────────────

const store: Task[] = [];
let nextId = 1;
let locked = false;
const waitQ: Array<() => void> = [];
const listeners = new Set<() => void>();

async function lock() {
  if (!locked) { locked = true; return; }
  await new Promise<void>((r) => waitQ.push(r));
}
function unlock() {
  const next = waitQ.shift();
  if (next) next(); else locked = false;
}

// ── 工具 ────────────────────────────────────────────────────

const writeTasksTool = tool(
  async ({ tasks }): Promise<string> => {
    await lock();
    let result: string;
    try {
      store.length = 0;
      for (const t of tasks) {
        store.push(t);
        if (t.id >= nextId) nextId = t.id + 1;
      }
      result = JSON.stringify(store, null, 2);
    } finally { unlock(); }
    listeners.forEach((fn) => fn());
    return result;
  },
  {
    name: "write_tasks",
    description: "Overwrite the global task board. Full array each time. Mutex-protected.",
    schema: z.object({
      tasks: z.array(z.object({
        id: z.number().describe("Unique task id"),
        content: z.string().describe("What needs to be done"),
        status: z.enum(["pending", "in_progress", "completed"]),
      })),
    }),
  }
);

export const tasksTools = [writeTasksTool];
export function getTasks(): Task[] { return [...store]; }
export function getTasksPrompt(): string {
  if (!store.length) return "";
  const list = store.map((t) => `  #${t.id} [${t.status}] ${t.content}`).join("\n");
  return `\n\nCurrent Tasks:\n${list}\nNext id: ${nextId}`;
}
export function onTasksChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
