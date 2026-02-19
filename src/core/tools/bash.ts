import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { execSync } from "child_process";

/**
 * Bash: meta 工具，通往整个 Unix 世界的入口。
 * 失败是信息，不是错误 — exitCode + stdout + stderr 全返回。
 */
export const bashTool = tool(
  ({ command, timeout = 30000 }): string => {
    try {
      const stdout = execSync(command, {
        timeout,
        encoding: "utf-8",
        maxBuffer: 1024 * 1024,
        stdio: ["pipe", "pipe", "pipe"],
      });
      return JSON.stringify({ exitCode: 0, stdout, stderr: "" });
    } catch (e: unknown) {
      const err = e as { status?: number; stdout?: string; stderr?: string };
      return JSON.stringify({
        exitCode: err.status ?? 1,
        stdout: err.stdout ?? "",
        stderr: err.stderr ?? "",
      });
    }
  },
  {
    name: "Bash",
    description:
      "Execute a bash command. Use for running scripts, installing packages, git operations, and any task not covered by specialized tools. Returns exitCode, stdout, stderr.",
    schema: z.object({
      command: z.string().describe("The bash command to execute"),
      timeout: z
        .number()
        .optional()
        .describe("Timeout in milliseconds (default 30000)"),
    }),
  }
);
