import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import { ChatOpenAI } from "@langchain/openai";

// ── 读取 config.json ────────────────────────────────────────

interface ProviderConfig {
  name: string;
  baseUrl: string;
  apiKey: string;   // 支持 $ENV_VAR 语法
  models: string[];
}

interface AppConfig {
  providers: ProviderConfig[];
  router: Record<string, string>;  // route → "provider:model"
}

const __dirname = dirname(fileURLToPath(import.meta.url));
const configPath = resolve(__dirname, "../../config.json");
const config: AppConfig = JSON.parse(readFileSync(configPath, "utf-8"));

const providerMap = new Map(config.providers.map((p) => [p.name, p]));

// ── 解析 API Key（支持 $ENV_VAR） ───────────────────────────

function resolveApiKey(raw: string): string {
  if (raw.startsWith("$")) {
    const envName = raw.slice(1);
    const val = process.env[envName];
    if (!val) {
      console.error(`Environment variable ${envName} is not set.`);
      process.exit(1);
    }
    return val;
  }
  return raw;
}

// ── 模型路由 ─────────────────────────────────────────────────

export function getModel(route = "default"): ChatOpenAI {
  const entry = config.router[route] ?? config.router.default;
  const [providerName, ...modelParts] = entry.split(":");
  const modelId = modelParts.join(":");
  const provider = providerMap.get(providerName);

  if (!provider) {
    console.error(`Unknown provider: ${providerName}`);
    process.exit(1);
  }

  return new ChatOpenAI({
    model: modelId,
    temperature: 0,
    configuration: {
      apiKey: resolveApiKey(provider.apiKey),
      baseURL: provider.baseUrl,
    },
  });
}
