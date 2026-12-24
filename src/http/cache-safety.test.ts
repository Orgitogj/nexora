import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "./client.js";

const baseUrl = "https://api.example.test/v1";

function jsonResponse(value: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(value), {
    headers: { "Content-Type": "application/json", ...headers },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("origin restriction", () => {
  it.each(["https://evil.test/a", "\\\\evil.test/a"])("rejects %s", async (path) => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const client = createClient({ baseUrl, headers: { "X-API-Key": "secret" } });

    await expect(client.get(path)).rejects.toThrow("configured origin");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("allows another origin when the request opts in", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ ok: true }));
    const client = createClient({ baseUrl });

    await expect(
      client.get("https://files.example.test/a", { allowCrossOrigin: true }),
    ).resolves.toEqual({ ok: true });
  });
});
