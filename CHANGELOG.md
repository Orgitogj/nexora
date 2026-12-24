# Changelog

Versions follow [Semantic Versioning](https://semver.org). While the package is `0.x`, minor versions may contain breaking changes.

## 0.2.0 (2026-12-24)

### Breaking changes

- Requests to another origin are rejected unless they set `allowCrossOrigin: true`.
- Relative paths that leave the `baseUrl` path, such as `../admin`, are rejected.
- A `Retry-After` longer than `maxDelay` ends the retries instead of being waited out.
- Requests without `revalidate` no longer reuse stored `no-cache` responses.
- `NexoraCacheMissError` messages no longer contain query strings or custom keys, and `error.key` is non-enumerable.
- `CacheEntryMetadata` has new `status` and `body` properties.

### Added

- `allowCrossOrigin` request option.
- `client.auth.reset()` to use when the signed-in user changes.
- Optional `isRetained` method on `CacheStore`.

### Fixed

- Default headers and credentials could be sent to another host.
- A request could be replayed with another user's token after a `401`.
- A request in flight could write old data back after cache invalidation.
- Writing one entry could remove others needed for revalidation.
- Response interceptors ran twice on a `304`.
- Deduplicated callers shared one result object.
- `timeout` and `signal` did not end the wait for `getToken` and `refreshToken`.

## 0.1.0 (2026-11-18)

First release.
