'use client';

import type { FormEvent } from 'react';
import { useCallback, useEffect, useState } from 'react';
import { api, checkedFetch, errorText, readEvents } from '@/lib/http';
import type { AssistantStatus } from '@/shared/assistant';
const suggested = [
  { name: 'qwen3:4b', detail: 'Good balance. About 2.5 GB, needs around 6 GB of free memory.' },
  { name: 'qwen3:1.7b', detail: 'Lighter and faster, less precise. About 1.4 GB, needs around 3 GB.' },
  { name: 'qwen3:8b', detail: 'Better answers. About 5 GB, needs around 10 GB.' }
];
const gigabytes = (size: number) => size ? `${(size / 1e9).toFixed(1)} GB` : '';
export default function AssistantSettings({ notify }: { notify: (text: string) => void }) {
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [url, setUrl] = useState('');
  const [model, setModel] = useState('qwen3:4b');
  const [progress, setProgress] = useState<{ label: string; percent: number } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      const next = await api<AssistantStatus>('/api/assistant/status');
      setStatus(next);
      setUrl(next.url || '');
    } catch (failure) {
      setError(errorText(failure));
    }
  }, []);
  useEffect(() => void load(), [load]);
  const save = async (change: object, message: string) => {
    setBusy(true);
    setError('');
    try {
      await api('/api/assistant/settings', 'PUT', change);
      notify(message);
      await load();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };
  const download = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    setProgress({ label: 'Starting download', percent: 0 });
    try {
      const response = await checkedFetch('/api/assistant/models', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model }) });
      let finished = false;
      await readEvents(response, part => {
        if (part.error) throw new Error(part.error);
        if (part.status === 'success') finished = true;
        setProgress(previous => ({ label: part.total ? 'Downloading' : 'Preparing', percent: part.total ? Math.round((part.completed || 0) / part.total * 100) : previous?.percent || 0 }));
      });
      if (!finished) throw new Error('The download stopped early. Start it again to continue.');
      notify('The model is ready.');
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setProgress(null);
      await load();
    }
  };
  if (!status) return <section className="overview-panel empty-state">{error || 'Checking the local AI…'}</section>;
  return <section className="overview-panel form-panel"><h2>Assistant <span className={`status-pill ${status.ready ? 'positive' : 'warning'}`}>{!status.enabled ? 'Off' : status.ready ? 'Ready' : status.online ? 'Needs a model' : 'Not connected'}</span></h2><p className="panel-note">Uses Ollama, a free program that runs AI models on your own computer or server. Questions and company records are not sent to an outside AI service.</p>{error && <div className="form-error" role="alert">{error}</div>}
    <label className="check-row"><input type="checkbox" checked={status.enabled} disabled={busy} onChange={event => save({ enabled: event.target.checked }, event.target.checked ? 'Assistant turned on.' : 'Assistant turned off.')} />Show the assistant to the team</label>
    {!status.online && <ol className="setup-steps"><li>On the computer that runs ERP-connect, install Ollama from <a href="https://ollama.com/download" target="_blank" rel="noreferrer">ollama.com/download</a>.</li><li>Open it once, so it runs in the background.</li><li>Come back and press “Check again”.</li></ol>}
    {status.online && <>{!!status.models?.length && <label className="form-field">Model<select value={status.model} disabled={busy} onChange={event => save({ model: event.target.value }, 'Model changed.')}>{!status.ready && <option value={status.model}>Choose a model</option>}{status.models.map(item => <option key={item.name} value={item.name}>{item.name} {gigabytes(item.size)}</option>)}</select></label>}
      <form onSubmit={download}><h3>{status.models?.length ? 'Download another model' : 'Download a model'}</h3><div className="model-options">{suggested.map(item => <label key={item.name}><input type="radio" name="model" checked={model === item.name} onChange={() => setModel(item.name)} /><span><strong>{item.name}</strong><small>{item.detail}</small></span></label>)}</div>{progress ? <div className="download" role="status"><progress max={100} value={progress.percent} /><span>{progress.label} {progress.percent > 0 && `${progress.percent}%`}. Keep this page open.</span></div> : <button className="btn btn-sec">Download {model}</button>}</form></>}
    <details className="more-details"><summary>Use Ollama on another computer</summary><div className="inline-form"><input aria-label="Ollama address" value={url} onChange={event => setUrl(event.target.value)} placeholder="http://127.0.0.1:11434" /><button type="button" className="btn btn-sec" disabled={busy} onClick={() => save({ url }, 'Address saved.')}>Save address</button></div></details>
    <div className="form-actions"><button className="btn btn-sec" disabled={busy} onClick={() => load().then(() => notify('Checked the connection.'))}>Check again</button></div>
  </section>;
}
