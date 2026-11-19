import { describe, expect, it, mock } from "bun:test";
import {
  formatDeepSeek,
  formatMiniMax,
  formatZai,
  loadProviderUsage,
} from "./provider-usage";

describe("provider usage", () => {
  it("formats the three provider payloads", () => {
    expect(
      formatDeepSeek({
        balance_infos: [{ currency: "USD", total_balance: "4.41" }],
      }),
    ).toBe("DeepSeek $4.41");
    expect(
      formatZai({
        data: {
          limits: [
            { unit: 3, number: 5, usage: 2000, remaining: 0 },
            { unit: 6, number: 1, usage: 10000, remaining: 3927 },
          ],
        },
      }),
    ).toBe("Z.AI left 5h 0% · 7d 39%");
    expect(
      formatMiniMax({
        model_remains: [
          {
            model_name: "general",
            current_interval_remaining_percent: 0,
            current_weekly_remaining_percent: 89,
          },
        ],
      }),
    ).toBe("MiniMax left 5h 0% · 7d 89%");
  });

  it("uses OpenCode credentials without exposing them in results", async () => {
    const fetcher = mock(async (input: string | URL | Request) => {
      const url = String(input);
      if (url.includes("deepseek")) {
        return Response.json({
          balance_infos: [{ currency: "CNY", total_balance: "12.50" }],
        });
      }
      if (url.includes("z.ai")) {
        return Response.json({
          data: {
            limits: [
              { unit: 3, number: 5, usage: 100, remaining: 75 },
              { unit: 6, number: 1, usage: 100, remaining: 25 },
            ],
          },
        });
      }
      return Response.json({
        model_remains: [
          {
            model_name: "general",
            current_interval_remaining_percent: 80,
            current_weekly_remaining_percent: 70,
          },
        ],
      });
    }) as unknown as typeof globalThis.fetch;
    const lines = await loadProviderUsage({
      auth: async () => [
        {
          integrationID: "deepseek",
          active: true,
          value: { key: "deepseek-secret" },
        },
        {
          integrationID: "zai-coding-plan",
          active: true,
          value: { key: "zai-secret" },
        },
        {
          integrationID: "minimax-coding-plan",
          active: true,
          value: { key: "minimax-secret" },
        },
      ],
      fetch: fetcher,
    });

    expect(lines).toEqual({
      deepseek: "DeepSeek ¥12.50",
      zai: "Z.AI left 5h 75% · 7d 25%",
      minimax: "MiniMax left 5h 80% · 7d 70%",
    });
    expect(JSON.stringify(lines)).not.toContain("secret");
  });

  it("fails soft per provider", async () => {
    const lines = await loadProviderUsage({
      auth: async () => [],
      fetch: mock(() => {
        throw new Error("must not fetch without credentials");
      }) as unknown as typeof globalThis.fetch,
    });
    expect(lines).toEqual({
      deepseek: "DeepSeek unavailable",
      zai: "Z.AI unavailable",
      minimax: "MiniMax unavailable",
    });
  });
});
