import { describe, expect, it } from "vitest";
import { NexoraCacheMissError } from "./cache-errors.js";
import { createCacheKey } from "./cache-key.js";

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
