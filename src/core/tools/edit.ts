import { tool } from "@langchain/core/tools";
import { z } from "zod";
import fs from "fs";

/**
 * Edit: 字符串替换编辑。old_string 必须在文件中唯一。
 */
export const editTool = tool(
  ({ file_path, old_string, new_string }): string => {
    try {
      const content = fs.readFileSync(file_path, "utf-8");
      const occurrences = content.split(old_string).length - 1;

      if (occurrences === 0) {
        return `Error: old_string not found in ${file_path}`;
      }
      if (occurrences > 1) {
        return `Error: old_string found ${occurrences} times in ${file_path}. Must be unique.`;
      }

      const newContent = content.replace(old_string, new_string);
      fs.writeFileSync(file_path, newContent, "utf-8");
      return `Successfully edited ${file_path}`;
    } catch (e: unknown) {
      return `Error: ${e instanceof Error ? e.message : String(e)}`;
    }
  },
  {
    name: "Edit",
    description:
      "Edit a file by replacing an exact string match. The old_string must appear exactly once in the file.",
    schema: z.object({
      file_path: z.string().describe("Absolute path to the file"),
      old_string: z.string().describe("The exact string to find (must be unique in the file)"),
      new_string: z.string().describe("The replacement string"),
    }),
  }
);
