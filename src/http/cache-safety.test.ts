import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "./client.js";

const baseUrl = "https://api.example.test/v1";

function jsonResponse(value: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(value), {
    headers: { "Content-Type": "application/json", ...headers },
  });
}

function cachingClient() {
  return createClient({
    baseUrl,
    credentials: "omit",
    cache: { enabled: true, revalidate: true },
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

describe("invalidation during a request", () => {
  it.each(["clear", "delete", "invalidateTag"] as const)(
    "does not cache an older response after %s",
    async (method) => {
      let resolveFetch!: (response: Response) => void;
      const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveFetch = resolve;
          }),
      );
      const client = cachingClient();

      const pending = client.get("/a", { cache: { tags: ["users"] } });
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
      if (method === "clear") client.cache.clear();
      else if (method === "delete") client.cache.delete("any");
      else client.cache.invalidateTag("users");
      resolveFetch(jsonResponse({ old: true }));

      await expect(pending).resolves.toEqual({ old: true });
      expect(client.cache.keys()).toEqual([]);
    },
  );

  it("does not join a request that started before clear()", async () => {
    const resolvers: Array<(response: Response) => void> = [];
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() => new Promise((resolve) => resolvers.push(resolve)));
    const client = createClient({ baseUrl, credentials: "omit", deduplication: true });

    const first = client.get("/a");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    client.cache.clear();
    const second = client.get("/a");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    resolvers[0]?.(jsonResponse(1));
    resolvers[1]?.(jsonResponse(2));

    await expect(Promise.all([first, second])).resolves.toEqual([1, 2]);
  });
});
