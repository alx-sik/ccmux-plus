import { join } from "node:path";
import { homedir } from "node:os";

export const PROVIDER_USAGE_REFRESH_MS = 5 * 60_000;

export interface ProviderUsageLines {
  deepseek: string;
  zai: string;
  minimax: string;
}

interface OpenCodeAuthEntry {
  integrationID?: unknown;
  active?: unknown;
  value?: {
    key?: unknown;
  };
}

interface ProviderUsageDeps {
  auth?: () => Promise<unknown>;
  fetch?: typeof globalThis.fetch;
}

const unavailable = (name: string): string => `${name} unavailable`;

function currencySymbol(currency: unknown): string {
  if (currency === "USD") return "$";
  if (currency === "CNY") return "¥";
  return typeof currency === "string" ? `${currency} ` : "";
}

function finiteNumber(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function remainingPercent(remaining: unknown, total: unknown): number | null {
  const left = finiteNumber(remaining);
  const limit = finiteNumber(total);
  if (left === null || limit === null || limit <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((left / limit) * 100)));
}

function percent(value: unknown): number | null {
  const parsed = finiteNumber(value);
  if (parsed === null) return null;
  return Math.max(0, Math.min(100, Math.round(parsed)));
}

export function formatDeepSeek(payload: unknown): string {
  if (!payload || typeof payload !== "object") return unavailable("DeepSeek");
  const infos = (payload as { balance_infos?: unknown }).balance_infos;
  if (!Array.isArray(infos) || infos.length === 0)
    return unavailable("DeepSeek");
  const info = infos[0];
  if (!info || typeof info !== "object") return unavailable("DeepSeek");
  const balance = finiteNumber(
    (info as { total_balance?: unknown }).total_balance,
  );
  if (balance === null) return unavailable("DeepSeek");
  const symbol = currencySymbol((info as { currency?: unknown }).currency);
  return `DeepSeek ${symbol}${balance.toFixed(2)}`;
}

export function formatZai(payload: unknown): string {
  const limits = (payload as { data?: { limits?: unknown } } | null | undefined)
    ?.data?.limits;
  if (!Array.isArray(limits)) return unavailable("Z.AI");
  const window = (unit: number, number: number) =>
    limits.find(
      (item) =>
        item &&
        typeof item === "object" &&
        (item as { unit?: unknown }).unit === unit &&
        (item as { number?: unknown }).number === number,
    ) as Record<string, unknown> | undefined;
  const fiveHour = window(3, 5);
  const weekly = window(6, 1);
  const fiveHourLeft = fiveHour
    ? remainingPercent(fiveHour.remaining, fiveHour.usage)
    : null;
  const weeklyLeft = weekly
    ? remainingPercent(weekly.remaining, weekly.usage)
    : null;
  if (fiveHourLeft === null || weeklyLeft === null) return unavailable("Z.AI");
  return `Z.AI left 5h ${fiveHourLeft}% · 7d ${weeklyLeft}%`;
}

export function formatMiniMax(payload: unknown): string {
  const remains = (payload as { model_remains?: unknown } | null | undefined)
    ?.model_remains;
  if (!Array.isArray(remains) || remains.length === 0) {
    return unavailable("MiniMax");
  }
  const general = remains.find(
    (item) =>
      item &&
      typeof item === "object" &&
      (item as { model_name?: unknown }).model_name === "general",
  );
  const item = (general ?? remains[0]) as Record<string, unknown>;
  const fiveHourLeft = percent(item.current_interval_remaining_percent);
  const weeklyLeft = percent(item.current_weekly_remaining_percent);
  if (fiveHourLeft === null || weeklyLeft === null) {
    return unavailable("MiniMax");
  }
  return `MiniMax left 5h ${fiveHourLeft}% · 7d ${weeklyLeft}%`;
}

async function openCodeAuth(): Promise<unknown> {
  const executable =
    process.env.OPENCODE_BIN ?? join(homedir(), ".opencode", "bin", "opencode");
  const proc = Bun.spawn([executable, "auth", "export"], {
    stdout: "pipe",
    stderr: "ignore",
  });
  const output = await new Response(proc.stdout).text();
  if ((await proc.exited) !== 0) throw new Error("opencode auth export failed");
  return JSON.parse(output);
}

function credentialMap(payload: unknown): Map<string, string> {
  const result = new Map<string, string>();
  if (!Array.isArray(payload)) return result;
  for (const entry of payload as OpenCodeAuthEntry[]) {
    if (entry.active !== true) continue;
    if (typeof entry.integrationID !== "string") continue;
    if (typeof entry.value?.key !== "string") continue;
    result.set(entry.integrationID, entry.value.key);
  }
  return result;
}

async function request(
  fetcher: typeof globalThis.fetch,
  url: string,
  key: string | undefined,
): Promise<unknown> {
  if (!key) throw new Error("credential missing");
  const response = await fetcher(url, {
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export async function loadProviderUsage(
  deps: ProviderUsageDeps = {},
): Promise<ProviderUsageLines> {
  let credentials: Map<string, string>;
  try {
    credentials = credentialMap(await (deps.auth ?? openCodeAuth)());
  } catch {
    return {
      deepseek: unavailable("DeepSeek"),
      zai: unavailable("Z.AI"),
      minimax: unavailable("MiniMax"),
    };
  }
  const fetcher = deps.fetch ?? globalThis.fetch;
  const [deepseek, zai, minimax] = await Promise.allSettled([
    request(
      fetcher,
      "https://api.deepseek.com/user/balance",
      credentials.get("deepseek"),
    ),
    request(
      fetcher,
      "https://api.z.ai/api/monitor/usage/quota/limit",
      credentials.get("zai-coding-plan"),
    ),
    request(
      fetcher,
      "https://www.minimax.io/v1/token_plan/remains",
      credentials.get("minimax-coding-plan"),
    ),
  ]);
  return {
    deepseek:
      deepseek.status === "fulfilled"
        ? formatDeepSeek(deepseek.value)
        : unavailable("DeepSeek"),
    zai:
      zai.status === "fulfilled" ? formatZai(zai.value) : unavailable("Z.AI"),
    minimax:
      minimax.status === "fulfilled"
        ? formatMiniMax(minimax.value)
        : unavailable("MiniMax"),
  };
}
