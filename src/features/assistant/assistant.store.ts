import { errorText, checkedFetch, readEvents } from '@/lib/http';
import type { AssistantAction, AssistantEvent } from '@/shared/assistant';
export interface ChatAction {
  action: AssistantAction;
  state: 'waiting' | 'saving' | 'saved' | 'dismissed';
  error?: string;
}
export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  actions: ChatAction[];
  error?: string;
}
interface ChatState {
  messages: ChatMessage[];
  busy: boolean;
  activity: string;
}
const STORAGE = 'erp:assistant';
let state: ChatState = { messages: [], busy: false, activity: '' };
let loaded = false;
let controller: AbortController | null = null;
const listeners = new Set<() => void>();
const empty = state;

/** The conversation is shared by the page and the side panel and ends with the browser tab. */
export const chatStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    if (!loaded) {
      loaded = true;
      try {
        const messages = JSON.parse(sessionStorage.getItem(STORAGE) || '[]');
        if (messages.length) update({ messages });
      } catch {/* A damaged history is simply dropped. */}
    }
    return () => void listeners.delete(listener);
  },
  read: () => state,
  readServer: () => empty
};
function update(change: Partial<ChatState>) {
  state = { ...state, ...change };
  if (!state.busy) try {
    sessionStorage.setItem(STORAGE, JSON.stringify(state.messages.slice(-40)));
  } catch {/* The conversation still works without being kept. */}
  listeners.forEach(listener => listener());
}
const editMessage = (id: number, change: (message: ChatMessage) => ChatMessage) => update({ messages: state.messages.map(message => message.id === id ? change(message) : message) });
export const setAction = (id: number, index: number, change: Partial<ChatAction>) => editMessage(id, message => ({ ...message, actions: message.actions.map((item, position) => position === index ? { ...item, ...change } : item) }));
export function clearChat() {
  controller?.abort();
  update({ messages: [], busy: false, activity: '' });
}
export const stopChat = () => controller?.abort();
export async function sendMessage(text: string) {
  const content = text.trim();
  if (!content || state.busy) return;
  const id = (state.messages.at(-1)?.id || 0) + 1;
  const history = [...state.messages, { role: 'user', content }].filter(message => message.content).map(message => ({
    role: message.role,
    // Outcomes are part of the conversation, so the model knows what was really saved.
    content: message.content + ('actions' in message ? (message as ChatMessage).actions.map(item => `\n[${item.action.title}: ${item.state === 'saved' ? 'saved by the user' : item.state === 'dismissed' ? 'dismissed by the user' : 'not confirmed'}]`).join('') : '')
  }));
  update({ busy: true, activity: 'Thinking', messages: [...state.messages, { id, role: 'user', content, actions: [] }, { id: id + 1, role: 'assistant', content: '', actions: [] }] });
  const own = controller = new AbortController();
  try {
    const response = await checkedFetch('/api/assistant/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages: history }), signal: own.signal });
    await readEvents(response, (event: AssistantEvent) => {
      if (own.signal.aborted) return;
      if (event.type === 'text') {
        if (state.activity) update({ activity: '' });
        editMessage(id + 1, message => ({ ...message, content: message.content + event.text }));
      } else if (event.type === 'activity') update({ activity: event.label });
      else if (event.type === 'action') editMessage(id + 1, message => ({ ...message, actions: [...message.actions, { action: event.action, state: 'waiting' }] }));
      else if (event.type === 'error') editMessage(id + 1, message => ({ ...message, error: event.message }));
    });
  } catch (error) {
    if (!own.signal.aborted) editMessage(id + 1, message => ({ ...message, error: errorText(error) }));
  } finally {
    if (controller === own) {
      editMessage(id + 1, message => message.content || message.actions.length || message.error ? message : { ...message, content: 'Stopped.' });
      update({ busy: false, activity: '' });
    }
  }
}
