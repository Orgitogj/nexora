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

describe("no-cache entries", () => {
  const client = () => createClient({ baseUrl, credentials: "omit", cache: { enabled: true } });
  const respond = () =>
    vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(() =>
        Promise.resolve(jsonResponse({ a: 1 }, { ETag: '"v1"', "Cache-Control": "no-cache" })),
      );

  it("is not reused by a request without revalidation", async () => {
    const fetchMock = respond();
    const api = client();

    await api.get("/a", { cache: { revalidate: true } });
    await api.get("/a");

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("is a miss for cache-only without revalidation", async () => {
    respond();
    const api = client();

    await api.get("/a", { cache: { revalidate: true } });

    await expect(api.get("/a", { cache: { policy: "cache-only" } })).rejects.toMatchObject({
      name: "NexoraCacheMissError",
    });
  });

  it("is not a network-first fallback without revalidation", async () => {
    const fetchMock = respond();
    const api = client();
    await api.get("/a", { cache: { revalidate: true } });
    fetchMock.mockRejectedValue(new TypeError("offline"));

    await expect(
      api.get("/a", { cache: { policy: "network-first" }, retry: false }),
    ).rejects.toThrow("offline");
  });
});

describe("base path", () => {
  it.each(["../admin", "/a/../../admin", "%2e%2e/admin", "\\admin"])("rejects %s", async (path) => {
    const fetchMock = vi.spyOn(globalThis, "fetch");

    await expect(createClient({ baseUrl }).get(path)).rejects.toThrow("baseUrl path");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["/users/../posts", "https://api.example.test/v1/posts"],
    ["https://api.example.test/other", "https://api.example.test/other"],
  ])("allows %s", async (path, expected) => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({}));

    await createClient({ baseUrl }).get(path);

    expect(fetchMock.mock.calls[0]?.[0]).toBe(expected);
  });
});
