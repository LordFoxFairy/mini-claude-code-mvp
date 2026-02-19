import { AsyncLocalStorage } from "async_hooks";

/**
 * 跟踪当前运行上下文（用于识别父子 Agent 关系）。
 * 存储当前正在执行的 Tool Call ID (即 Parent ID)。
 */
export const runContext = new AsyncLocalStorage<string>();
