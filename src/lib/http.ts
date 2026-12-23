const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    url: string,
  ) {
    super(`HTTP ${status} from ${new URL(url).host}`);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * JSON request with a timeout and backoff. 4xx (except 429) fails immediately.
 * The timeout is short because someone may be waiting for a verdict: retrying a
 * stalled connection is faster than sitting it out.
 */
export async function requestJson<T>(
  url: string,
  init: RequestInit & { timeoutMs?: number; retries?: number } = {},
): Promise<T> {
  const { timeoutMs = 7_000, retries = 2, headers, ...rest } = init;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(700 * 2 ** (attempt - 1) + Math.random() * 300);
    try {
      const response = await fetch(url, {
        ...rest,
        cache: "no-store",
        headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...headers },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new HttpError(response.status, url);
      return (await response.json()) as T;
    } catch (error) {
      lastError = error;
      const status = error instanceof HttpError ? error.status : 0;
      if (status >= 400 && status < 500 && status !== 429) break;
      if (attempt < retries) {
        const reason = error instanceof Error ? error.message : String(error);
        console.warn(`[http] retrying ${new URL(url).host}${new URL(url).pathname}: ${reason}`);
      }
    }
  }
  throw lastError;
}

/** Runs `worker` over `items` with at most `limit` in flight. */
export async function mapLimit<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  let cursor = 0;
  const run = async () => {
    while (cursor < items.length) {
      const index = cursor++;
      await worker(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
}
