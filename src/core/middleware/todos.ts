import { tool } from "@langchain/core/tools";
import { z } from "zod";

export interface TodoItem {
  content: string;
  status: "pending" | "in_progress" | "completed";
}

const store: TodoItem[] = [];
const listeners = new Set<() => void>();

const writeTodosTool = tool(
  ({ todos }): string => {
    store.length = 0;
    store.push(...todos);
    listeners.forEach((fn) => fn());
    return JSON.stringify(store, null, 2);
  },
  {
    name: "write_todos",
    description: "Overwrite the entire todo list. Full array each time.",
    schema: z.object({
      todos: z.array(z.object({
        content: z.string().describe("What needs to be done"),
        status: z.enum(["pending", "in_progress", "completed"]),
      })),
    }),
  }
);

export const todosTools = [writeTodosTool];
export function getTodos(): TodoItem[] { return [...store]; }
export function getTodosPrompt(): string {
  if (!store.length) return "";
  const list = store.map((t) => `  [${t.status}] ${t.content}`).join("\n");
  return `\n\nCurrent Todos:\n${list}`;
}
export function onTodosChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
