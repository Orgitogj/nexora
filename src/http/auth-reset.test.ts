import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "./client.js";

const baseUrl = "https://api.example.test";

function response(status: number): Response {
  return new Response(JSON.stringify({ status }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("client.auth.reset", () => {
  it("does not replay a request sent before the reset", async () => {
    const first = deferred<Response>();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockReturnValue(first.promise);
    const refreshToken = vi.fn(() => Promise.resolve("userB"));
    let token = "userA";
    const client = createClient({ baseUrl, auth: { getToken: () => token, refreshToken } });

    const pending = client.post("/pay", { amount: 1 });
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    token = "userB";
    client.auth.reset();
    first.resolve(response(401));

    await expect(pending).rejects.toMatchObject({ status: 401, data: { status: 401 } });
    expect(refreshToken).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not replay when the reset happens during a refresh", async () => {
    const refresh = deferred<string>();
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(response(401));
    const refreshToken = vi.fn(() => refresh.promise);
    const client = createClient({ baseUrl, auth: { getToken: () => "userA", refreshToken } });

    const pending = client.post("/pay", { amount: 1 });
    await vi.waitFor(() => expect(refreshToken).toHaveBeenCalledOnce());
    client.auth.reset();
    refresh.resolve("refreshed");

    await expect(pending).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not send a request still waiting for its token", async () => {
    const token = deferred<string>();
    const fetchMock = vi.spyOn(globalThis, "fetch");
    const client = createClient({ baseUrl, auth: { getToken: () => token.promise } });

    const pending = client.post("/pay", { amount: 1 });
    client.auth.reset();
    token.resolve("userB");

    await expect(pending).rejects.toThrow("Authentication was reset");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not share an earlier session's refresh with a new request", async () => {
    const stale = deferred<string>();
    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) =>
      Promise.resolve(
        response(new Headers(init?.headers).get("authorization") === "Bearer fresh" ? 200 : 401),
      ),
    );
    const refreshToken = vi
      .fn<() => Promise<string>>()
      .mockReturnValueOnce(stale.promise)
      .mockResolvedValueOnce("fresh");
    const client = createClient({ baseUrl, auth: { getToken: () => "expired", refreshToken } });

    const earlier = client.get("/a");
    const earlierError = expect(earlier).rejects.toMatchObject({ status: 401 });
    await vi.waitFor(() => expect(refreshToken).toHaveBeenCalledOnce());
    client.auth.reset();

    await expect(client.get("/b")).resolves.toEqual({ status: 200 });
    stale.resolve("stale");
    await earlierError;
  });
});
