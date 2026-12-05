// Jedi-Council – HTTP-Server (ohne Framework).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from './lib/store.mjs';
import { resolveProvider } from './lib/providers.mjs';
import { Orchestrator, createSession, DEFAULT_LIMITS } from './lib/orchestrator.mjs';
import { LIBRARY, DEFAULT_COUNCIL, normalizeMember, byId } from './lib/personas.mjs';
import { castPrompt, personaPrompt } from './lib/prompts.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createApp({ dataDir = process.env.JEDI_DATA_DIR || path.join(here, 'data'), provider } = {}) {
  const store = createStore(dataDir);
  provider = provider || resolveProvider({ dataDir });
  const orch = new Orchestrator({ store, provider });
  orch.recoverInterrupted();
  const listeners = new Map(); // sessionId -> Set(res)

  const examples = loadExamples();

  orch.on('update', (s) => {
    const set = listeners.get(s.id);
    if (!set) return;
    const payload = `data: ${JSON.stringify(publicSession(s))}\n\n`;
    for (const res of set) res.write(payload);
  });

  function publicSession(s) {
    return { ...s, running: orch.isRunning(s.id) };
  }

  function loadExamples() {
    const dir = path.join(here, 'examples');
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => {
      try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; }
    }).filter(Boolean).map((s) => ({ ...s, example: true }));
  }

  function providerInfo() {
    const settings = store.getSettings();
    const ackKey = `${provider.id}|${provider.model}`;
    return {
      id: provider.id,
      label: provider.label,
      model: provider.model,
      destination: provider.destination,
      live: provider.live,
      acknowledged: settings.ack === ackKey
    };
  }

  function summary(s) {
    return {
      id: s.id, title: s.title || s.question.slice(0, 60), question: s.question, createdAt: s.createdAt, updatedAt: s.updatedAt,
      status: s.status, members: s.members.map((m) => ({ id: m.id, name: m.name, hue: m.hue })),
      recommendation: s.decision?.recommendation || '', review: s.decision?.review?.when || '',
      journal: s.journal, example: Boolean(s.example), running: orch.isRunning(s.id)
    };
  }

  function resolveMembers(list) {
    const custom = store.getCustomMembers();
    const out = [];
    for (const [i, m] of (list || []).entries()) {
      const base = typeof m === 'string' ? (byId(m) || custom.find((c) => c.id === m)) : m;
      if (!base) continue;
      const n = normalizeMember(base, i);
      if (!out.some((o) => o.id === n.id)) out.push(n);
    }
    return out.slice(0, 7);
  }

  async function modelOnce(tag, prompt, effort = 'medium') {
    const res = await provider.complete({ tag, ...prompt, effort });
    return res;
  }

  // ------------------------------------------------------------- Routen
  async function api(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean).slice(1); // ohne "api"
    const method = req.method;
    const body = ['POST', 'PUT', 'PATCH'].includes(method) ? await readBody(req) : null;

    if (parts[0] === 'status' && method === 'GET') {
      return json(res, 200, { provider: providerInfo(), limits: DEFAULT_LIMITS });
    }
    if (parts[0] === 'ack' && method === 'POST') {
      const settings = store.getSettings();
      settings.ack = `${provider.id}|${provider.model}`;
      settings.ackAt = new Date().toISOString();
      store.saveSettings(settings);
      return json(res, 200, { provider: providerInfo() });
    }
    if (parts[0] === 'library' && method === 'GET') {
      return json(res, 200, { library: LIBRARY, custom: store.getCustomMembers(), defaultCouncil: DEFAULT_COUNCIL });
    }
    if (parts[0] === 'members') {
      if (method === 'POST') {
        const list = store.getCustomMembers();
        const m = normalizeMember(body, list.length + LIBRARY.length);
        if (LIBRARY.some((l) => l.id === m.id)) m.id = `${m.id}-eigen`;
        const idx = list.findIndex((x) => x.id === m.id);
        if (idx >= 0) list[idx] = m; else list.push(m);
        store.saveCustomMembers(list);
        return json(res, 200, { member: m });
      }
      if (method === 'DELETE' && parts[1]) {
        store.saveCustomMembers(store.getCustomMembers().filter((m) => m.id !== parts[1]));
        return json(res, 200, { ok: true });
      }
    }
    if (parts[0] === 'persona' && method === 'POST') {
      if (!provider.live) return json(res, 409, { error: 'Ohne eingerichtetes Modell kann kein Profil entworfen werden. Füllen Sie die Felder selbst aus.' });
      if (!providerInfo().acknowledged) return json(res, 409, { error: 'Bitte zuerst bestätigen, an welchen Anbieter Eingaben gehen.' });
      const name = String(body?.name || '').trim();
      if (!name) return json(res, 400, { error: 'Bitte einen Namen angeben.' });
      const r = await modelOnce('persona', personaPrompt(name, String(body?.hint || '')));
      return json(res, 200, { member: normalizeMember({ ...r.data, name: r.data.name || name }, LIBRARY.length + store.getCustomMembers().length), costUsd: r.costUsd });
    }
    if (parts[0] === 'cast' && method === 'POST') {
      if (!provider.live) return json(res, 409, { error: 'Ohne eingerichtetes Modell gibt es keinen Besetzungsvorschlag. Wählen Sie die Mitglieder selbst.' });
      if (!providerInfo().acknowledged) return json(res, 409, { error: 'Bitte zuerst bestätigen, an welchen Anbieter Eingaben gehen.' });
      const q = String(body?.question || '').trim();
      if (q.length < 20) return json(res, 400, { error: 'Schildern Sie die Lage etwas ausführlicher, damit der Vorschlag passt.' });
      const lib = [...LIBRARY, ...store.getCustomMembers()];
      const r = await modelOnce('cast', castPrompt(q, lib), 'medium');
      const seats = (r.data.seats || []).slice(0, 5).map((seat, i) => {
        const base = seat.library_id && lib.find((l) => l.id === seat.library_id);
        const member = normalizeMember(base || seat, i);
        return { member, contribution: seat.contribution, fromLibrary: Boolean(base) };
      });
      return json(res, 200, { reading: r.data.reading, seats, costUsd: r.costUsd });
    }
    if (parts[0] === 'councils') {
      if (method === 'GET') return json(res, 200, { councils: store.getCouncils() });
      if (method === 'POST') {
        const list = store.getCouncils();
        const name = String(body?.name || 'Mein Beirat').slice(0, 60);
        const members = resolveMembers(body?.members);
        if (!members.length) return json(res, 400, { error: 'Ein Beirat braucht mindestens ein Mitglied.' });
        const c = { id: `beirat-${Date.now().toString(36)}`, name, members };
        list.push(c);
        store.saveCouncils(list);
        return json(res, 200, { council: c });
      }
      if (method === 'DELETE' && parts[1]) {
        store.saveCouncils(store.getCouncils().filter((c) => c.id !== parts[1]));
        return json(res, 200, { ok: true });
      }
    }
    if (parts[0] === 'sessions') {
      if (!parts[1]) {
        if (method === 'GET') {
          return json(res, 200, { sessions: store.listSessions().map(summary), examples: examples.map(summary) });
        }
        if (method === 'POST') {
          if (!provider.live) return json(res, 409, { error: 'Es ist kein Modell eingerichtet. Öffnen Sie die Beispielsitzung oder richten Sie einen Anbieter ein (siehe Einrichtung).' });
          if (!providerInfo().acknowledged) return json(res, 409, { error: 'Bitte zuerst bestätigen, an welchen Anbieter Ihre Eingaben gehen.', needsAck: true });
          const question = String(body?.question || '').trim();
          if (question.length < 15) return json(res, 400, { error: 'Schildern Sie Ihre Lage in mindestens einem vollständigen Satz.' });
          const members = resolveMembers(body?.members);
          if (members.length < 2) return json(res, 400, { error: 'Berufen Sie mindestens zwei Mitglieder.' });
          const limits = {
            maxRounds: clamp(Number(body?.limits?.maxRounds) || DEFAULT_LIMITS.maxRounds, 1, 8),
            maxCostUsd: clamp(Number(body?.limits?.maxCostUsd) || DEFAULT_LIMITS.maxCostUsd, 0.2, 20)
          };
          const s = createSession({ id: store.newId(), question: question.slice(0, 8000), members, limits, provider });
          store.saveSession(s);
          orch.run(s.id);
          return json(res, 201, { session: publicSession(s) });
        }
      }
      const id = parts[1];
      const ex = examples.find((e) => e.id === id);
      const s = ex || store.getSession(id);
      if (!s) return json(res, 404, { error: 'Diese Sitzung gibt es nicht (mehr).' });
      if (parts[2] === 'stream' && method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
        res.write(`data: ${JSON.stringify(publicSession(s))}\n\n`);
        if (ex) return; // Beispiel ändert sich nicht
        if (!listeners.has(id)) listeners.set(id, new Set());
        listeners.get(id).add(res);
        const ping = setInterval(() => res.write(': ping\n\n'), 25000);
        req.on('close', () => { clearInterval(ping); listeners.get(id)?.delete(res); });
        return;
      }
      if (!parts[2] && method === 'GET') return json(res, 200, { session: publicSession(s) });
      if (ex) return json(res, 409, { error: 'Die Beispielsitzung ist nur zum Ansehen. Starten Sie eine eigene Beratung.' });
      if (!parts[2] && method === 'DELETE') {
        if (orch.isRunning(id)) orch.command(s, 'pause');
        store.deleteSession(id);
        return json(res, 200, { ok: true });
      }
      if (parts[2] === 'input' && method === 'POST') {
        const text = String(body?.text || '').trim();
        if (!text) return json(res, 400, { error: 'Leerer Einwurf.' });
        const kind = s.status === 'wartet' ? 'antwort' : (['fakt', 'korrektur', 'vertraulich', 'frage'].includes(body?.kind) ? body.kind : 'fakt');
        const to = body?.to && s.members.some((m) => m.id === body.to) ? body.to : 'rat';
        const ev = orch.userInput(s, { text, to, kind });
        if (provider.live) orch.run(id);
        return json(res, 200, { event: ev });
      }
      if (parts[2] === 'command' && method === 'POST') {
        const cmd = body?.cmd;
        if (cmd === 'resume') {
          if (!provider.live) return json(res, 409, { error: 'Kein Modell eingerichtet.' });
          orch.run(id);
          return json(res, 200, { ok: true });
        }
        if (!['decide', 'assume', 'deepen', 'pause'].includes(cmd)) return json(res, 400, { error: 'Unbekannter Befehl.' });
        if (cmd === 'deepen' && s.status === 'beschlossen') return json(res, 409, { error: 'Der Beschluss steht. Ergänzen Sie eine neue Information, um erneut zu beraten.' });
        orch.command(s, cmd);
        if (cmd !== 'pause' && provider.live) orch.run(id);
        return json(res, 200, { ok: true });
      }
      if (parts[2] === 'journal' && method === 'POST') {
        const j = s.journal || {};
        const now = new Date().toISOString();
        if (typeof body?.decided === 'string') { j.decided = body.decided.slice(0, 4000); j.decidedAt = j.decidedAt || now; }
        if (typeof body?.outcome === 'string') { j.outcome = body.outcome.slice(0, 4000); j.outcomeAt = now; }
        if (typeof body?.verdict === 'string') j.verdict = ['richtig', 'teilweise', 'falsch', ''].includes(body.verdict) ? body.verdict : '';
        s.journal = j;
        orch.save(s);
        return json(res, 200, { journal: j });
      }
    }
    return json(res, 404, { error: 'Unbekannter Endpunkt.' });
  }

  // ------------------------------------------------------------- Statisches
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webmanifest': 'application/manifest+json' };
  function serveStatic(req, res, url) {
    let file;
    if (url.pathname.startsWith('/fonts/')) {
      const name = path.basename(url.pathname);
      const pkg = ['bricolage-grotesque', 'instrument-sans', 'jetbrains-mono'].find((p) => name.startsWith(`${p}-`)) || null;
      if (!pkg) return json(res, 404, { error: 'Nicht gefunden' });
      file = path.join(here, 'node_modules', '@fontsource', pkg, 'files', name);
    } else {
      const rel = url.pathname === '/' || !path.extname(url.pathname) ? '/index.html' : url.pathname;
      file = path.join(here, 'public', path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
      if (!file.startsWith(path.join(here, 'public'))) return json(res, 403, { error: 'Verboten' });
    }
    fs.readFile(file, (err, data) => {
      if (err) return json(res, 404, { error: 'Nicht gefunden' });
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/portraits/') ? 'max-age=31536000' : 'no-cache' });
      res.end(data);
    });
  }

  const token = process.env.JEDI_TOKEN;
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (token) {
      const cookieOk = (req.headers.cookie || '').split(';').some((c) => c.trim() === `jc_token=${token}`);
      if (url.searchParams.get('token') === token) {
        res.setHeader('Set-Cookie', `jc_token=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000`);
      } else if (!cookieOk) {
        res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Zugang nur mit Token: /?token=…');
      }
    }
    try {
      if (url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
          return json(res, 403, { error: 'Fremde Herkunft abgelehnt.' });
        }
        return await api(req, res, url);
      }
      return serveStatic(req, res, url);
    } catch (err) {
      console.error(err);
      if (!res.headersSent) json(res, err.statusCode || 500, { error: err.message || 'Interner Fehler' });
    }
  });

  return { server, store, orch, provider };
}

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 1e6) { const e = new Error('Anfrage zu groß'); e.statusCode = 413; reject(e); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { const e = new Error('Ungültiges JSON'); e.statusCode = 400; reject(e); }
    });
    req.on('error', reject);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { server, provider } = createApp();
  const port = Number(process.env.PORT) || 4747;
  const host = process.env.HOST || '127.0.0.1';
  if (host !== '127.0.0.1' && host !== 'localhost' && !process.env.JEDI_TOKEN) {
    console.warn('Warnung: Server ist im Netzwerk erreichbar, aber JEDI_TOKEN ist nicht gesetzt.');
  }
  server.listen(port, host, () => {
    console.log(`Jedi-Council läuft auf http://${host === '0.0.0.0' ? 'localhost' : host}:${port}`);
    console.log(`Modellanbieter: ${provider.label}${provider.model ? ` (${provider.model})` : ''}`);
    if (!provider.live) console.log('Kein Modell eingerichtet – nur die Beispielsitzung ist verfügbar. Siehe README.');
  });
}
