/** Preserve the native Response API, but never treat an HTTP failure as a saved record. */
export async function checkedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await globalThis.fetch(input, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw new Error(navigator.onLine ? 'The server could not be reached. Please try again.' : 'You’re offline. Reconnect and try again.');
  }
  if (!response.ok) {
    const body = await response.clone().json().catch(() => null);
    throw new Error(body?.error || `Request failed (${response.status}). Please try again.`);
  }
  return response;
}

/** Reads or sends JSON and returns the parsed answer. */
export async function api<T = any>(url: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await checkedFetch(url, { method, ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  return response.json();
}

/** Reads a newline-delimited JSON stream as it arrives. */
export async function readEvents(response: Response, onEvent: (event: any) => void) {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  while (true) {
    const { done, value } = await reader.read();
    pending += decoder.decode(value, { stream: !done });
    const lines = pending.split('\n');
    pending = done ? '' : lines.pop()!;
    for (const line of lines) if (line.trim()) onEvent(JSON.parse(line));
    if (done) return;
  }
}
export const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
