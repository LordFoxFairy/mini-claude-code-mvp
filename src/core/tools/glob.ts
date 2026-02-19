import { tool } from "@langchain/core/tools";
import { z } from "zod";
import { glob } from "glob";

/**
 * Glob: 文件模式匹配，返回匹配的文件路径列表。
 */
export const globTool = tool(
  async ({ pattern, cwd }): Promise<string> => {
    try {
      const files = await glob(pattern, {
        cwd: cwd || process.cwd(),
        nodir: false,
        absolute: true,
      });
      if (files.length === 0) {
        return "No files matched the pattern.";
      }
      return files.join("\n");
    } catch (e: unknown) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`;
    }
  },
  {
    name: "Glob",
    description:
      'Find files matching a glob pattern. Returns absolute paths. Example: "**/*.ts", "src/**/*.ts"',
    schema: z.object({
      pattern: z.string().describe('Glob pattern (e.g. "**/*.ts")'),
      cwd: z
        .string()
        .optional()
        .describe("Working directory for the search (default: cwd)"),
    }),
  }
);
