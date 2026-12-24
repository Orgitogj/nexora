# Nexora

Nexora (`nexora-http` on npm) is a TypeScript-first HTTP client for mobile applications. It wraps the standard `fetch` API and has no runtime dependencies.

It takes care of the work most apps repeat around every API call:

- building URLs and sending and parsing JSON
- retrying temporary failures and timing out slow requests
- attaching access tokens and refreshing them on `401`
- caching responses and merging identical requests
- reporting failures as errors you can tell apart

## Contents

- [Status](#status)
- [Install](#install)
- [Quick start](#quick-start)
- [Making requests](#making-requests)
- [Configuration](#configuration)
- [Retries](#retries)
- [Timeouts and cancellation](#timeouts-and-cancellation)
- [Authentication](#authentication)
- [Caching](#caching)
- [Deduplication](#deduplication)
- [Interceptors](#interceptors)
- [Errors](#errors)
- [Security](#security)
- [Exports](#exports)
- [Development](#development)

## Status

Nexora is a pre-release (`0.x`); the API may change between minor versions.

> **This README describes version 0.2.0, which is not on npm yet.** The published 0.1.0 lacks `allowCrossOrigin`, `client.auth.reset()` and the fixes listed in the [changelog](./CHANGELOG.md).

It is tested with Vitest on Node. Behaviour on React Native/Hermes has **not been verified yet**; a validation app is included in [`validation/react-native`](./validation/react-native). In particular, React Native's `fetch` may not honour `credentials: "omit"`, which caching and deduplication rely on. Test on a device before relying on them in a production app.

## Install

```sh
npm install nexora-http
```

Requirements:

- A runtime with the standard `fetch`, `Headers`, `Response`, `URL` and `AbortController` APIs.
- ES modules (`import`). There is no CommonJS build.

TypeScript types are included.

## Quick start

```ts
import { createClient } from "nexora-http";

const api = createClient({
  baseUrl: "https://api.example.com/v1",
  timeout: 10_000,
});

interface User {
  id: number;
  name: string;
}

const user = await api.get<User>("/users/1"); // GET https://api.example.com/v1/users/1
const created = await api.post<{ name: string }, User>("/users", { name: "Alex" });
```

## Making requests

| Method                            | Body |
| --------------------------------- | ---- |
| `api.get(path, options?)`         | none |
| `api.post(path, body, options?)`  | JSON |
| `api.put(path, body, options?)`   | JSON |
| `api.patch(path, body, options?)` | JSON |
| `api.delete(path, options?)`      | none |

Each returns the parsed JSON body, or `undefined` for an empty response. A non-empty response that is not JSON is an error.

The type argument, such as `get<User>`, is not checked at runtime. To check the data, pass a `validate` function. If it throws, the request fails with a `NexoraResponseError`.

```ts
const user = await api.get("/users/1", {
  validate: (data) => parseUser(data), // e.g. a Zod or Valibot parser
});
```

### Query parameters

```ts
await api.get("/users", { query: { page: 2, active: true } });
```

`null` and `undefined` values are skipped.

### Paths and origins

A leading `/` is relative to `baseUrl`, including its path. Relative paths cannot climb out of that path with `../`.

Requests must stay on the `baseUrl` origin. To call another origin, pass `allowCrossOrigin: true` on that request. Client default headers and credentials are sent with it, so only do this for trusted destinations. Managed authentication never leaves the origin, so add `auth: false` on an authenticated client.

```ts
await api.get("https://files.example.com/report.json", { allowCrossOrigin: true });
```

## Configuration

### Client options

`createClient(options)` accepts:

| Option          | Default                 | Purpose                                                      |
| --------------- | ----------------------- | ------------------------------------------------------------ |
| `baseUrl`       | required                | Prefix for every path                                        |
| `headers`       | none                    | Headers sent with every request                              |
| `credentials`   | runtime's default       | `fetch` credentials mode                                     |
| `timeout`       | none                    | Time limit in milliseconds                                   |
| `retry`         | see [Retries](#retries) | `maxRetries`, `baseDelay`, `maxDelay`                        |
| `auth`          | none                    | `getToken` and `refreshToken`                                |
| `cache`         | disabled                | `enabled`, `ttl`, `policy`, `revalidate`, `maxEntries`       |
| `deduplication` | `false`                 | Share one network call between identical simultaneous `GET`s |

### Request options

| Option             | Purpose                                                             |
| ------------------ | ------------------------------------------------------------------- |
| `query`            | Query string parameters                                             |
| `headers`          | Extra headers; they override client headers of the same name        |
| `credentials`      | Overrides the client value                                          |
| `timeout`          | Overrides the client value                                          |
| `signal`           | An `AbortSignal` to cancel the request                              |
| `retry`            | Overrides retry settings, or `false` to disable                     |
| `auth`             | `false` to skip managed authentication                              |
| `validate`         | Checks and converts the parsed JSON                                 |
| `cache`            | `enabled`, `ttl`, `policy`, `revalidate`, `key`, `tags`, or `false` |
| `deduplication`    | Overrides the client value                                          |
| `allowCrossOrigin` | Allows a URL outside the `baseUrl` origin                           |

## Retries

Retries are on by default: 3 retries with exponential backoff, a 500 ms base delay and a 5 s maximum delay.

Only `GET`, `PUT` and `DELETE` are retried, on network errors and on status `408`, `429`, `500`, `502`, `503` and `504`. `Retry-After` is respected up to `maxDelay`; if the server asks for a longer wait, the request is not retried and fails with that status. Raise `maxDelay` to wait longer.

```ts
const api = createClient({ baseUrl, retry: { maxRetries: 5, baseDelay: 300 } });

await api.get("/health", { retry: false });
```

## Timeouts and cancellation

`timeout` covers the network request, retries and waiting for `getToken` and `refreshToken`, but not time spent inside interceptors. There is no default, so set one. A timed-out callback is not cancelled, only no longer awaited.

To cancel a request, pass an abort signal:

```ts
const controller = new AbortController();
const pending = api.get("/search", { signal: controller.signal });

controller.abort(); // pending rejects with an "AbortError"
```

## Authentication

```ts
const api = createClient({
  baseUrl: "https://api.example.com",
  auth: {
    getToken: () => tokenStore.accessToken,
    refreshToken: async () => {
      const token = await refreshAccessToken();
      tokenStore.accessToken = token;
      return token;
    },
  },
});
```

- The token is sent as `Authorization: Bearer <token>`. If `getToken` returns `null`, no token is sent.
- On a `401`, the client refreshes the token and replays the request once, **including `POST` and `PATCH`**. Concurrent requests share one refresh.
- Authenticated requests only go to the configured origin and do not follow redirects.
- Pass `auth: false` to skip authentication. Passing your own `Authorization` header in the request options also replaces it.

**Call `client.auth.reset()` whenever the signed-in user changes**, such as on logout or login. Requests started before the call are never replayed with the new token: one already sent keeps its `401` error, and one not yet sent is rejected.

```ts
async function logout() {
  tokenStore.accessToken = null;
  api.auth.reset();
  api.cache.clear();
}
```

A refresh that is already running still finishes. If your `refreshToken` saves the token, check there that the user has not changed.

## Caching

Caching is off by default and is in memory only, so it does not survive an app restart.

```ts
const api = createClient({
  baseUrl: "https://api.example.com",
  credentials: "omit",
  cache: { enabled: true, ttl: 60_000 },
});
```

### What gets cached

A request is cached only when all of these are true:

- it is a `GET` without `validate`
- its credentials mode is `"omit"`, so responses that depend on cookies are never shared
- it does not use managed authentication
- it has no headers other than `Accept` and `Accept-Language`, counting client headers and those added by interceptors

Responses with `Cache-Control: no-store`, `Vary: *`, or a `Vary` field other than `Accept` or `Accept-Language` are not stored.

### Policies

| Policy          | Behaviour                                                             |
| --------------- | --------------------------------------------------------------------- |
| `cache-first`   | Default. Use a fresh entry, otherwise fetch                           |
| `network-first` | Fetch; fall back to the cache only on a network error                 |
| `cache-only`    | Never fetch; throw `NexoraCacheMissError` if there is no usable entry |
| `no-store`      | Skip the cache                                                        |

### Freshness and revalidation

`ttl` (default 60 s) is an upper bound. A server `Cache-Control: max-age` or `Expires` header can shorten it, and `Age` is accounted for.

With `revalidate: true`, stale entries that have an `ETag` or `Last-Modified` are checked with a conditional request, and a `304` reuses the stored body. In this mode `cache-only` and the `network-first` fallback can return stale entries. Responses marked `no-cache` are stored only when revalidation is on, and requests without it do not reuse them.

### Size and invalidation

The cache is unlimited unless you set `maxEntries`, which evicts the least recently used entry. Setting it is recommended on mobile.

```ts
await api.get("/users/42", { cache: { tags: ["users", "user:42"] } });

api.cache.invalidateTag("users"); // returns the number of entries removed
api.cache.clear();
```

`api.cache` provides `get`, `has`, `delete`, `clear`, `keys`, `invalidateTag` and `invalidateTags`. Any removal also stops requests then in flight from writing to the cache.

## Deduplication

With `deduplication: true`, identical `GET` requests made at the same time share one network call, and each caller receives its own copy of the result.

It applies only with `credentials: "omit"` and without managed authentication, custom headers, `validate`, a `timeout` or a `signal`.

## Interceptors

```ts
// Add a header to every request
api.interceptors.request.use(({ url, init }) => {
  const headers = new Headers(init.headers);
  headers.set("X-App-Version", "1.4.0");
  return { url, init: { ...init, headers } };
});

// Log each response; runs for error statuses too
api.interceptors.response.use((response) => {
  console.log(response.status, response.url);
  return response;
});

// Whatever this returns is what the caller catches
const id = api.interceptors.error.use((error) => {
  reportError(error);
  return error;
});

api.interceptors.error.eject(id);
```

A custom header like the one above turns off caching and deduplication for the request.

## Errors

| Error                    | When                                                    | Extra properties               |
| ------------------------ | ------------------------------------------------------- | ------------------------------ |
| `NexoraError`            | Non-2xx status                                          | `status`, `statusText`, `data` |
| `NexoraResponseError`    | Response is not valid JSON or fails `validate`          | `status`, `cause`              |
| `NexoraCacheMissError`   | `cache-only` with no usable entry                       | `key`                          |
| `TimeoutError` (by name) | `timeout` elapsed                                       |                                |
| `AbortError` (by name)   | Cancelled with `signal`                                 |                                |
| `TypeError`              | Network failure, or a redirect on an authenticated call |                                |

```ts
import { NexoraError } from "nexora-http";

try {
  await api.get("/users/1");
} catch (error) {
  if (error instanceof NexoraError && error.status === 404) {
    // not found
  } else if (error instanceof Error && error.name === "TimeoutError") {
    // too slow
  } else {
    throw error;
  }
}
```

## Security

- `NexoraCacheMissError` leaves query strings and custom keys out of its message, but `error.key` holds the full key.
- `NexoraError.data` is the server's response body. Check it before logging it.
- Do not build paths or `allowCrossOrigin` URLs from untrusted input. A full URL on the same origin can point outside the `baseUrl` path.

## Exports

| Export                                                       | Kind     |
| ------------------------------------------------------------ | -------- |
| `createClient`                                               | function |
| `NexoraError`, `NexoraResponseError`, `NexoraCacheMissError` | classes  |
| `parseJson(response, { validate? })`                         | function |
| `createMemoryCache({ maxEntries? })`                         | function |
| `createCacheKey(url, headers, method?)`                      | function |

`createMemoryCache` is a standalone store; `createClient` cannot yet be given a custom one. Option, interceptor and cache types are exported too.

## Development

Requirements: Node.js 22.12 or newer.

```sh
npm ci                # install dev dependencies from the lockfile
npm run build         # compile src/ to dist/ (JS, .d.ts, source maps)
npm run typecheck     # type-check without emitting
npm run test          # run the test suite once (Vitest)
npm run test:watch    # run tests in watch mode
npm run lint          # lint with ESLint
npm run format        # format all files with Prettier
npm run format:check  # verify formatting without writing
npm run check         # typecheck + lint + format:check + test
```

| Path                      | Contents                        |
| ------------------------- | ------------------------------- |
| `src/index.ts`            | Public exports                  |
| `src/http/`               | Client implementation and tests |
| `validation/react-native` | React Native validation app     |

## License

[MIT](./LICENSE)
