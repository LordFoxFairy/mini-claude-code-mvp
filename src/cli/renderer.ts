/**
 * Claude Code 风格终端渲染器。
 *
 * 布局（从上到下）：
 *   1. 静态日志区 — 工具调用记录，滚动打印（不被擦除）
 *   2. 动态区（原地刷新）：
 *      a. Agent 树 — 显示活跃的 Spawn 及其内部工具调用
 *      b. 主 spinner — 当前主 agent 状态
 *      c. 任务清单 — [x] / [ ] 格式的 tasks/todos
 */

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const C = {
  gray: "\x1b[90m", cyan: "\x1b[36m", green: "\x1b[32m", yellow: "\x1b[33m",
  bold: "\x1b[1m", dim: "\x1b[2m", reset: "\x1b[0m",
};

// ── 数据类型 ─────────────────────────────────────────────────

export interface AgentNode {
  id: string;
  description: string;
  status: "running" | "thinking" | "done";
  toolUses: number;
  currentAction: string | null;  // 当前正在执行的工具名 + 摘要
}

export interface CheckItem {
  id?: number;
  content: string;
  done: boolean;
}

// ── 工具函数 ─────────────────────────────────────────────────

function isWide(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0x303e) ||
    (code >= 0x3041 && code <= 0x33bf) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff01 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x20000 && code <= 0x2fffd) ||
    (code >= 0x30000 && code <= 0x3fffd)
  );
}

function truncate(s: string, maxW: number): string {
  let w = 0, i = 0;
  while (i < s.length && w < maxW) {
    if (s[i] === "\x1b") {
      const end = s.indexOf("m", i);
      if (end !== -1) { i = end + 1; continue; }
    }
    const code = s.codePointAt(i)!;
    const cw = isWide(code) ? 2 : 1;
    if (w + cw > maxW) break;
    w += cw;
    i += code > 0xffff ? 2 : 1;
  }
  return i < s.length ? s.slice(0, i) + "…" + C.reset : s;
}

// ── Renderer ─────────────────────────────────────────────────

export class Renderer {
  private lines = 0;
  private frame = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private ok: boolean;
  private cols: number;
  private painting = false;

  // 数据
  private agents = new Map<string, AgentNode>();   // Spawn agent 树
  private status: string | null = null;            // 主 agent 状态行
  private checks: CheckItem[] = [];                // 任务清单

  constructor() {
    this.ok = process.stdout.isTTY === true;
    this.cols = process.stdout.columns || 80;
    if (this.ok) {
      process.stdout.on("resize", () => { this.cols = process.stdout.columns || 80; });
    }
  }

  start() {
    if (!this.ok || this.timer) return;
    this.timer = setInterval(() => {
      this.frame = (this.frame + 1) % FRAMES.length;
      if (!this.painting) this.paint();
    }, 80);
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.wipe();

    // 静态打印最终任务清单
    if (this.checks.length) {
      const out = this.buildChecklist();
      process.stdout.write(out.join("\n") + "\n");
    }

    this.agents.clear();
    this.checks = [];
    this.status = null;
    this.lines = 0;
  }

  /** 打印静态日志行 */
  log(line: string) {
    if (!this.ok) { process.stdout.write(line + "\n"); return; }
    this.painting = true;
    this.wipe();
    process.stdout.write(truncate(line, this.cols - 1) + "\n");
    this.paint();
    this.painting = false;
  }

  // ── Agent 树操作 ───────────────────────────────────────────

  addAgent(id: string, description: string) {
    this.agents.set(id, { id, description, status: "running", toolUses: 0, currentAction: null });
  }

  removeAgent(id: string) {
    const a = this.agents.get(id);
    if (a) a.status = "done";
  }

  setAgentAction(agentId: string, action: string | null) {
    const a = this.agents.get(agentId);
    if (a) {
      a.currentAction = action;
      if (action) a.toolUses++;
    }
  }

  setAgentThinking(agentId: string) {
    const a = this.agents.get(agentId);
    if (a) { a.status = "thinking"; a.currentAction = null; }
  }

  // ── 状态 + 任务 ───────────────────────────────────────────

  setStatus(s: string | null) { this.status = s; }

  updateChecks(items: CheckItem[]) { this.checks = items; }

  // ── 渲染 ──────────────────────────────────────────────────

  private paint() {
    if (!this.ok) return;
    this.wipe();

    const out: string[] = [];

    // 1. Agent 树
    const running = [...this.agents.values()].filter((a) => a.status !== "done");
    if (running.length) {
      out.push(`  ${C.cyan}${FRAMES[this.frame]}${C.reset} ${C.bold}Running ${running.length} agent${running.length > 1 ? "s" : ""}...${C.reset}`);
      for (let i = 0; i < running.length; i++) {
        const a = running[i];
        const isLast = i === running.length - 1;
        const branch = isLast ? "└─" : "├─";
        const cont = isLast ? "   " : "│  ";
        const spinner = `${C.cyan}${FRAMES[this.frame]}${C.reset}`;
        const desc = truncate(`${a.description}`, this.cols - 12);
        const stats = `${C.dim}· ${a.toolUses} tool use${a.toolUses !== 1 ? "s" : ""}${C.reset}`;
        out.push(truncate(`  ${C.dim}${branch}${C.reset} ${spinner} ${desc} ${stats}`, this.cols - 1));
        // 子工具当前动作
        if (a.currentAction) {
          out.push(truncate(`  ${C.dim}${cont}  └─${C.reset} ${C.dim}${a.currentAction}${C.reset}`, this.cols - 1));
        } else if (a.status === "thinking") {
          out.push(truncate(`  ${C.dim}${cont}  └─${C.reset} ${C.dim}Thinking...${C.reset}`, this.cols - 1));
        }
      }
    } else if (this.status) {
      // 无 agent 时显示主状态
      out.push(`  ${C.cyan}${FRAMES[this.frame]}${C.reset} ${C.dim}${this.status}${C.reset}`);
    }

    // 2. 任务清单
    if (this.checks.length) {
      out.push("");
      for (const it of this.checks) {
        const box = it.done ? `${C.green}[✓]${C.reset}` : `${C.gray}[ ]${C.reset}`;
        const id = it.id !== undefined ? `${C.dim}#${it.id}${C.reset} ` : "";
        const style = it.done ? C.dim : "";
        out.push(truncate(`  ${box} ${id}${style}${it.content}${C.reset}`, this.cols - 1));
      }
    }

    if (!out.length) return;
    process.stdout.write(out.map((l) => `\x1b[2K${l}`).join("\n") + "\n");
    this.lines = out.length;
  }

  private buildChecklist(): string[] {
    const out: string[] = [];
    for (const it of this.checks) {
      const box = it.done ? `${C.green}[✓]${C.reset}` : `${C.gray}[ ]${C.reset}`;
      const id = it.id !== undefined ? `${C.dim}#${it.id}${C.reset} ` : "";
      const style = it.done ? C.dim : "";
      out.push(truncate(`  ${box} ${id}${style}${it.content}${C.reset}`, this.cols - 1));
    }
    return out;
  }

  private wipe() {
    if (!this.lines) return;
    process.stdout.write(`\x1b[${this.lines}A`);
    for (let i = 0; i < this.lines; i++) process.stdout.write("\x1b[2K\n");
    process.stdout.write(`\x1b[${this.lines}A`);
    this.lines = 0;
  }
}
