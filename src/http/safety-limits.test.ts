import { afterEach, describe, expect, it, vi } from "vitest";
import { NexoraCacheMissError } from "./cache-errors.js";
import { createCacheKey } from "./cache-key.js";
import { createClient } from "./client.js";

const baseUrl = "https://api.example.test";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("NexoraCacheMissError", () => {
  it("keeps secrets out of the message and serialized form", () => {
    const key = createCacheKey(
      "https://user:pass@api.example.test/a?api_key=secret",
      new Headers(),
    );
    const error = new NexoraCacheMissError(key);

    expect(error.message).toBe("No valid cache entry for GET https://api.example.test/a");
    expect(JSON.stringify(error)).not.toContain("secret");
    expect(Object.keys(error)).not.toContain("key");
    expect(error.key).toBe(key);
  });

  it("does not repeat a custom key", () => {
    expect(new NexoraCacheMissError("token:secret").message).toBe(
      "No valid cache entry for a custom key",
    );
  });
});

describe("Retry-After limit", () => {
  it("returns the response instead of waiting longer than maxDelay", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ reason: "busy" }), {
        status: 503,
        headers: { "Retry-After": "86400" },
      }),
    );
    const client = createClient({ baseUrl });

    await expect(client.get("/a")).rejects.toMatchObject({
      status: 503,
      data: { reason: "busy" },
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
