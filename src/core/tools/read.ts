import { tool } from "@langchain/core/tools";
import { z } from "zod";
import fs from "fs";

/**
 * Read: 读文件，带行号格式化输出，支持 offset/limit。
 */
export const readTool = tool(
  ({ file_path, offset = 0, limit }): string => {
    try {
      const content = fs.readFileSync(file_path, "utf-8");
      const lines = content.split("\n");
      const start = offset;
      const end = limit ? start + limit : lines.length;
      const slice = lines.slice(start, end);

      const formatted = slice
        .map((line, i) => `${String(start + i + 1).padStart(6)}  ${line}`)
        .join("\n");

      return formatted || "(empty file)";
    } catch (e: unknown) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`;
    }
  },
  {
    name: "Read",
    description:
      "Read a file and return its contents with line numbers. Supports offset and limit for large files.",
    schema: z.object({
      file_path: z.string().describe("Absolute path to the file"),
      offset: z
        .number()
        .optional()
        .describe("Line offset to start reading from (0-indexed, default 0)"),
      limit: z
        .number()
        .optional()
        .describe("Maximum number of lines to read"),
    }),
  }
);
