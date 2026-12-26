'use client';

import type { FormEvent } from 'react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ArrowUp, Check, RotateCcw, Square } from 'lucide-react';
import { api, errorText } from '@/lib/http';
import { useAuth } from '@/providers/AuthProvider';
import { assistantActionRoutes } from '@/shared/assistant';
import type { AssistantStatus } from '@/shared/assistant';
import { chatStore, clearChat, sendMessage, setAction, stopChat } from './assistant.store';
import type { ChatAction } from './assistant.store';
import MessageText from './MessageText';
const prompts = {
  Admin: ['What needs my attention today?', 'Who still owes us money?', 'What did we spend this month, by category?', 'Remind me to call the bank tomorrow at 10'],
  Employee: ['What should I work on first?', 'Am I checked in today?', 'Request annual leave for next Monday', 'Add a task to prepare my weekly report']
};
function ActionCard({ item, messageId, index, onNavigate }: { item: ChatAction; messageId: number; index: number; onNavigate?: (() => void) | undefined }) {
  const { action, state, error } = item;
  const route = assistantActionRoutes[action.kind];
  const confirm = async () => {
    setAction(messageId, index, { state: 'saving', error: '' });
    try {
      await api(route.url, 'POST', action.body);
      setAction(messageId, index, { state: 'saved' });
    } catch (failure) {
      setAction(messageId, index, { state: 'waiting', error: errorText(failure) });
    }
  };
  return <section className={`chat-action is-${state}`} aria-label={action.title}><h3>{action.title}</h3><dl>{action.summary.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>
    {error && <p className="form-error" role="alert">{error}</p>}
    {state === 'saved' ? <p className="chat-saved"><Check size={16} />Saved <Link href={route.href} onClick={() => onNavigate?.()}>Open</Link></p> : state === 'dismissed' ? <p className="muted">Dismissed</p> : <div className="chat-action-buttons"><button className="btn btn-primary" disabled={state === 'saving'} onClick={confirm}>{state === 'saving' ? 'Saving…' : 'Confirm'}</button><button className="btn btn-sec" disabled={state === 'saving'} onClick={() => setAction(messageId, index, { state: 'dismissed' })}>Dismiss</button></div>}
  </section>;
}
export default function AssistantChat({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const { messages, busy, activity } = useSyncExternalStore(chatStore.subscribe, chatStore.read, chatStore.readServer);
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState('');
  const end = useRef<HTMLDivElement>(null);
  const check = useCallback(() => {
    setFailed(false);
    api<AssistantStatus>('/api/assistant/status').then(setStatus).catch(() => setFailed(true));
  }, []);
  useEffect(check, [check]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, activity]);
  useEffect(() => {
    // A question typed on the overview is asked as soon as the assistant is ready.
    const url = new URL(window.location.href);
    const question = url.searchParams.get('ask');
    if (!status || !question) return;
    url.searchParams.delete('ask');
    window.history.replaceState(null, '', url.pathname + url.search);
    if (status.ready) void sendMessage(question);else setDraft(question);
  }, [status]);
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!draft.trim() || busy || !status?.ready) return;
    void sendMessage(draft);
    setDraft('');
  };
  const admin = user?.role === 'Admin';
  const unavailable = failed ? 'The assistant could not be checked.' : status && !status.ready ? !status.enabled ? 'The assistant is turned off.' : !status.online ? 'The local AI isn’t running yet.' : 'No AI model is installed yet.' : '';
  return <div className="chat">
    <div className="chat-scroll">
      {unavailable && <div className="chat-setup" role="status"><strong>{unavailable}</strong><p>{failed ? 'Check your connection and try again.' : admin ? 'It runs on your own computer or server, so company data stays with you. Setup takes one install and one download.' : 'Ask your administrator to connect it. The daily brief on Overview works without it.'}</p><div>{admin && !failed && <Link className="btn btn-primary" href="/admin?tab=assistant" onClick={() => onNavigate?.()}>Set up the assistant</Link>}<button className="btn btn-sec" onClick={check}>Check again</button></div></div>}
      {!messages.length && !unavailable && <div className="chat-empty"><h2>What do you need, {user?.name.split(' ')[0]}?</h2><p>I can look up {admin ? 'tasks, people, invoices, expenses and customers' : 'your tasks, attendance and time off'}, and prepare new records for you to confirm.</p><div className="chat-prompts">{prompts[admin ? 'Admin' : 'Employee'].map(prompt => <button key={prompt} disabled={!status?.ready} onClick={() => sendMessage(prompt)}>{prompt}</button>)}</div></div>}
      {messages.map(message => <div key={message.id} className={`chat-message from-${message.role}`}>{message.content && <div className="chat-text">{message.role === 'user' ? <p>{message.content}</p> : <MessageText text={message.content} />}</div>}{message.actions.map((item, index) => <ActionCard key={index} item={item} index={index} messageId={message.id} onNavigate={onNavigate} />)}{message.error && <p className="form-error" role="alert">{message.error}</p>}</div>)}
      {busy && activity && <p className="chat-activity" role="status">{activity}…</p>}
      <div ref={end} />
    </div>
    <form className="chat-form" onSubmit={submit}><textarea aria-label="Message" rows={1} maxLength={4000} placeholder={status?.ready === false ? 'Connect the local AI to start' : 'Ask about your work, or say what to add'} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
          event.preventDefault();
          submit();
        }
      }} />{messages.length > 0 && !busy && <button type="button" className="icon-button" onClick={clearChat} aria-label="Start a new conversation" title="New conversation"><RotateCcw size={17} /></button>}{busy ? <button type="button" className="chat-send" onClick={stopChat} aria-label="Stop"><Square size={15} /></button> : <button className="chat-send" disabled={!draft.trim() || !status?.ready} aria-label="Send"><ArrowUp size={18} /></button>}</form>
    <p className="chat-note">{status?.ready ? `Runs on your own ${status.model}. ` : ''}Check important answers. Nothing is saved until you confirm it.</p>
  </div>;
}
