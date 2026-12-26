import { getSetting } from '../workspace-settings.js';
export const RECOMMENDED_MODEL = 'qwen3:4b';
export interface ModelMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: { function: { name: string; arguments: Record<string, unknown> } }[];
  tool_name?: string;
}
export async function assistantConfig() {
  return {
    enabled: (await getSetting('assistant_enabled')) !== 'false',
    url: (process.env.OLLAMA_URL || (await getSetting('assistant_url')) || 'http://127.0.0.1:11434').replace(/\/+$/, ''),
    model: process.env.OLLAMA_MODEL || (await getSetting('assistant_model')) || ''
  };
}
export async function listModels(url: string): Promise<{ name: string; size: number }[]> {
  const response = await fetch(`${url}/api/tags`, { signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`The AI service answered with ${response.status}.`);
  const body = await response.json() as any;
  return (body.models || []).map((model: any) => ({ name: String(model.name), size: Number(model.size || 0) }));
}
const capabilityCache = new Map<string, string[]>();
export async function modelCapabilities(url: string, model: string): Promise<string[]> {
  const key = `${url}|${model}`;
  if (!capabilityCache.has(key)) {
    const response = await fetch(`${url}/api/show`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model }), signal: AbortSignal.timeout(8000) });
    if (!response.ok) return ['completion'];
    capabilityCache.set(key, ((await response.json()) as any).capabilities || ['completion']);
  }
  return capabilityCache.get(key)!;
}

/** Reads newline-delimited JSON, which Ollama uses for both chat and downloads. */
export async function* readLines(response: Response): AsyncGenerator<any> {
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  while (true) {
    const { done, value } = await reader.read();
    pending += decoder.decode(value, { stream: !done });
    const lines = pending.split('\n');
    pending = done ? '' : lines.pop()!;
    for (const line of lines) if (line.trim()) yield JSON.parse(line);
    if (done) return;
  }
}
export async function openChat(options: { url: string; model: string; messages: ModelMessage[]; tools?: unknown[]; thinking: boolean; signal: AbortSignal; limit?: number }) {
  const response = await fetch(`${options.url}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: options.signal, body: JSON.stringify({ model: options.model, messages: options.messages, stream: true, keep_alive: '10m', ...(options.tools?.length ? { tools: options.tools } : {}), ...(options.thinking ? { think: false } : {}), options: { temperature: 0.2, num_ctx: 8192, ...(options.limit ? { num_predict: options.limit } : {}) } }) });
  if (!response.ok) {
    const detail = await response.json().catch(() => null) as any;
    throw new Error(/memory/i.test(detail?.error || '') ? 'This computer doesn’t have enough free memory for the selected model. Choose a smaller one in Settings.' : detail?.error || `The AI service answered with ${response.status}.`);
  }
  return readLines(response);
}
