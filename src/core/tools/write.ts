import { tool } from "@langchain/core/tools";
import { z } from "zod";
import fs from "fs";
import path from "path";

/**
 * Write: 写文件，自动创建目录，返回确认信息。
 */
export const writeTool = tool(
  ({ file_path, content }): string => {
    try {
      fs.mkdirSync(path.dirname(file_path), { recursive: true });
      fs.writeFileSync(file_path, content, "utf-8");
      return `Successfully wrote ${content.length} characters to ${file_path}`;
    } catch (e: unknown) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`;
    }
  },
  {
    name: "Write",
    description:
      "Write content to a file. Creates parent directories if needed. Overwrites existing files.",
    schema: z.object({
      file_path: z.string().describe("Absolute path to the file"),
      content: z.string().describe("Content to write"),
    }),
  }
);
