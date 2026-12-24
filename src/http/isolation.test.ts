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

describe("deduplicated results", () => {
  it("gives each caller its own copy", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() => Promise.resolve(jsonResponse({ user: { name: "Alex" } })));
    const client = createClient({ baseUrl, credentials: "omit", deduplication: true });

    const [first, second] = await Promise.all([
      client.get<{ user: { name: string } }>("/a"),
      client.get<{ user: { name: string } }>("/a"),
    ]);
    first.user.name = "changed";

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(second.user.name).toBe("Alex");
  });
});
