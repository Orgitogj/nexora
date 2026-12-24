import type { ResponseValidator } from "./response-validator.js";
import type { CacheRequestOptions, ClientCacheOptions } from "./cache-types.js";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type QueryValue = string | number | boolean | null | undefined;
export type QueryParams = Record<string, QueryValue>;

export interface RetryOptions {
  maxRetries?: number;
  baseDelay?: number;
  maxDelay?: number;
}

export interface AuthOptions {
  getToken: () => string | null | Promise<string | null>;
  refreshToken?: () => Promise<string | null>;
}

export interface ClientOptions {
  baseUrl: string;
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  timeout?: number;
  retry?: RetryOptions;
  auth?: AuthOptions;
  cache?: ClientCacheOptions;
  deduplication?: boolean;
}

export interface RequestConfig<T = unknown> {
  headers?: Record<string, string>;
  credentials?: RequestCredentials;
  query?: QueryParams;
  timeout?: number;
  signal?: AbortSignal;
  retry?: RetryOptions | false;
  auth?: boolean;
  validate?: ResponseValidator<T>;
  cache?: CacheRequestOptions | false;
  deduplication?: boolean;
  /**
   * Allows this request to leave the `baseUrl` origin. Client default headers and
   * credentials are sent with it, so only enable it for trusted destinations.
   */
  allowCrossOrigin?: boolean;
}

export interface RequestOptions<T = unknown> extends RequestConfig<T> {
  method: HttpMethod;
  body?: BodyInit;
}
