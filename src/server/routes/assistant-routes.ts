import type { Application } from 'express';
import { currentUser, isAdmin, requireRole } from '../middleware/authentication.js';
import { setSetting } from '../services/workspace-settings.js';
import { assistantConfig, listModels, readLines, RECOMMENDED_MODEL } from '../services/assistant/local-model.js';
import { converse, warmUp } from '../services/assistant/conversation.js';
import { dailyBrief } from '../services/assistant/daily-brief.js';
import type { AssistantEvent, AssistantStatus } from '../../shared/assistant.js';
const modelName = /^[a-zA-Z0-9][\w.:/-]{0,119}$/;
export function registerAssistantRoutes(app: Application) {
  const busy = new Set<number>();
  let downloading = false;
  const inspect = async () => {
    const config = await assistantConfig();
    try {
      const models = await listModels(config.url);
      // A single installed model needs no configuration.
      const model = models.find(item => item.name === config.model || item.name === `${config.model}:latest`)?.name || (!config.model ? models[0]?.name : '') || '';
      return { ...config, online: true, models, active: model };
    } catch {
      return { ...config, online: false, models: [], active: '' };
    }
  };
  app.get('/api/assistant/brief', async (req, res) => {
    res.json(await dailyBrief(currentUser(req)));
  });
  app.get('/api/assistant/status', async (req, res) => {
    const state = await inspect();
    const status: AssistantStatus = { enabled: state.enabled, online: state.online, ready: state.enabled && Boolean(state.active), model: state.active || state.model || (isAdmin(req) ? RECOMMENDED_MODEL : ''), ...(isAdmin(req) ? { url: state.url, models: state.models } : {}) };
    res.json(status);
    // Opening the assistant is the cue to load the model, so the first answer comes sooner.
    if (status.ready) void warmUp(state.url, state.active, currentUser(req));
  });
  app.put('/api/assistant/settings', requireRole('Admin'), async (req, res) => {
    const { enabled, url, model } = req.body || {};
    if (url !== undefined) {
      let parsed: URL;
      try {
        parsed = new URL(String(url));
      } catch {
        return void res.status(400).json({ error: 'Enter a full address such as http://127.0.0.1:11434.' });
      }
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || /^169\.254\.|^\[?fe80:/i.test(parsed.hostname)) return void res.status(400).json({ error: 'That address can’t be used.' });
      await setSetting('assistant_url', parsed.origin + parsed.pathname.replace(/\/+$/, ''));
    }
    if (model !== undefined) {
      if (model && !modelName.test(String(model))) return void res.status(400).json({ error: 'That model name is not valid.' });
      await setSetting('assistant_model', String(model));
    }
    if (enabled !== undefined) await setSetting('assistant_enabled', String(Boolean(enabled)));
    res.json({ ok: true });
  });
  app.post('/api/assistant/models', requireRole('Admin'), async (req, res) => {
    const model = String(req.body?.model || '');
    if (!modelName.test(model)) return void res.status(400).json({ error: 'That model name is not valid.' });
    if (downloading) return void res.status(409).json({ error: 'A model is already downloading.' });
    downloading = true;
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    try {
      const { url } = await assistantConfig();
      const response = await fetch(`${url}/api/pull`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, stream: true }), signal: abort.signal });
      if (!response.ok) throw new Error('The AI service could not start this download.');
      res.setHeader('Content-Type', 'application/x-ndjson');
      for await (const part of readLines(response)) {
        if (part.error) throw new Error(part.error);
        res.write(JSON.stringify({ status: part.status, completed: part.completed, total: part.total }) + '\n');
      }
      await setSetting('assistant_model', model);
      res.end(JSON.stringify({ status: 'success' }) + '\n');
    } catch (error) {
      if (abort.signal.aborted) return;
      const message = error instanceof Error ? error.message : 'The download stopped.';
      if (res.headersSent) res.end(JSON.stringify({ error: message }) + '\n');else res.status(502).json({ error: message });
    } finally {
      downloading = false;
    }
  });
  app.post('/api/assistant/chat', async (req, res) => {
    const user = currentUser(req);
    const history = (Array.isArray(req.body?.messages) ? req.body.messages : []).filter((item: any) => ['user', 'assistant'].includes(item?.role) && String(item.content || '').trim()).slice(-12).map((item: any) => ({ role: item.role, content: String(item.content).slice(0, 4000) }));
    if (history.at(-1)?.role !== 'user') return void res.status(400).json({ error: 'Type a message first.' });
    if (busy.has(user.id)) return void res.status(409).json({ error: 'The assistant is still answering your last message.' });
    const state = await inspect();
    if (!state.enabled || !state.active) return void res.status(503).json({ error: state.enabled ? 'The local AI is not connected yet.' : 'The assistant is turned off.' });
    busy.add(user.id);
    const abort = new AbortController();
    res.on('close', () => abort.abort());
    res.setHeader('Content-Type', 'application/x-ndjson');
    res.setHeader('X-Accel-Buffering', 'no');
    const send = (event: AssistantEvent) => {
      if (!res.writableEnded) res.write(JSON.stringify(event) + '\n');
    };
    try {
      res.flushHeaders();
      for await (const event of converse({ url: state.url, model: state.active, user, history, signal: abort.signal })) send(event);
      send({ type: 'done' });
    } catch (error) {
      if (!abort.signal.aborted) {
        console.error('[Assistant]', error);
        send({ type: 'error', message: error instanceof TypeError ? 'The connection to the local AI was lost. Check that it is still running.' : error instanceof Error ? error.message : 'The assistant could not finish.' });
      }
    } finally {
      busy.delete(user.id);
      res.end();
    }
  });
}
