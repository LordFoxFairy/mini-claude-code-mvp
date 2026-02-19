import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { execSync } from "child_process";

/**
 * Grep: 内容搜索，结构化返回。基于 grep -rn。
 */
export const grepTool = tool(
  ({ pattern, path: searchPath, include }): string => {
    try {
      let cmd = `grep -rn "${pattern}" "${searchPath || "."}"`;
      if (include) {
        cmd = `grep -rn --include="${include}" "${pattern}" "${searchPath || "."}"`;
      }
      const stdout = execSync(cmd, {
        encoding: "utf-8",
        maxBuffer: 1024 * 1024,
        timeout: 15000,
      });
      return stdout || "No matches found.";
    } catch (e: unknown) {
      const err = e as { status?: number; stderr?: string; message?: string };
      if (err.status === 1) {
        return "No matches found.";
      }
      return `Error: ${err.stderr || err.message || String(e)}`;
    }
  },
  {
    name: "Grep",
    description:
      'Search file contents using regex pattern. Returns matching lines with file paths and line numbers. Example: pattern="import", path="src/"',
    schema: z.object({
      pattern: z.string().describe("Regex pattern to search for"),
      path: z
        .string()
        .optional()
        .describe("Directory or file to search in (default: current directory)"),
      include: z
        .string()
        .optional()
        .describe('File glob filter (e.g. "*.ts")'),
    }),
  }
);
