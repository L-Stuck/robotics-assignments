// fetch that retries on network errors (server just restarting, tab was in the background).
// HTTP error codes are returned as usual; only a failed connection is retried.
export async function fetchRetry(url, tries = 4, delay = 500) {
  let lastError;
  for (let i = 0; i < tries; i++) {
    try {
      return await fetch(url);
    } catch (err) {
      lastError = err;
      await new Promise((resolve) => setTimeout(resolve, delay * (i + 1)));
    }
  }
  throw lastError;
}
