import type { StructuredToolInterface } from "@langchain/core/tools";
import { bashTool } from "./bash";
import { readTool } from "./read";
import { writeTool } from "./write";
import { editTool } from "./edit";
import { globTool } from "./glob";
import { grepTool } from "./grep";

export const allTools: Record<string, StructuredToolInterface> = {
  Bash: bashTool,
  Read: readTool,
  Write: writeTool,
  Edit: editTool,
  Glob: globTool,
  Grep: grepTool,
};

export const toolList = Object.values(allTools);
