// Jedi-Council – Oberfläche (ohne Framework, ohne Build).
const main = document.getElementById('main');
const toastEl = document.getElementById('toast');
let cleanup = () => {};
let STATUS = null;
let LIB = null;

// ------------------------------------------------------------ Hilfen
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const initials = (name) => { const t = String(name).replace(/^(Die|Der|Das)\s+/, '').split(/\s+/); return (t[0][0] + (t.length > 1 ? t[t.length - 1][0] : (t[0][1] || ''))).toUpperCase(); };
const short = (m) => m.short || String(m.name).split(/\s+/).pop();
const fmtDate = (iso) => iso ? new Date(iso).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const fmtUsd = (v) => `${(v || 0).toFixed(2).replace('.', ',')} $`;
const KIND = { real: 'reale Person', fiktiv: 'fiktive Figur', rolle: 'eigene Rolle' };
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const ICONS = {
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M7 7l10 10M17 7L7 17"/>',
  stamp: '<path d="M5 20h14M7 16h10l-1.2-4H8.2z"/><path d="M10 12V8.5a2 2 0 1 1 4 0V12"/>',
  layers: '<path d="M12 3.5l8.5 4.5-8.5 4.5L3.5 8z"/><path d="M3.5 12.5l8.5 4.5 8.5-4.5"/>',
  pause: '<path d="M9 5.5v13M15 5.5v13"/>',
  play: '<path d="M8 5.5l11 6.5-11 6.5z"/>',
  panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M14.5 4.5v15"/>',
  spark: '<path d="M12 3.5l1.9 5.3 5.3 1.9-5.3 1.9L12 17.9l-1.9-5.3-5.3-1.9 5.3-1.9z"/>',
  users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5a6 6 0 0 1 12 0"/><path d="M15.5 5.3a3.3 3.3 0 0 1 0 6.4M21 19.5a6 6 0 0 0-3.6-5.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>'
};
const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;

async function api(path, opts = {}) {
  const res = await fetch(`/api/${path}`, {
    method: opts.method || 'GET',
    headers: opts.body ? { 'Content-Type': 'application/json' } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Fehler ${res.status}`); e.data = data; throw e; }
  return data;
}

function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastEl.classList.remove('show'), 3200);
}

async function loadStatus() {
  STATUS = await api('status');
  $$('[data-nav="/einrichtung"]').forEach((a) => a.classList.toggle('warn', !STATUS.provider.live));
  return STATUS;
}

// Thema
function applyThemeColor() {
  const meta = $('meta[name="theme-color"]');
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#ffffff';
}
$$('[data-theme-toggle]').forEach((b) => b.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('jc-theme', next);
  applyThemeColor();
}));
applyThemeColor();

// ------------------------------------------------------------ Porträts und Haptik
// Gemalte Silhouetten (Higgsfield, ohne Gesichter). Eigene Mitglieder behalten ihre Initialen.
const PORTRAITS = new Set(('curie picard munger leia vorsteherin seneca arendt drucker feynman ostrom franklin kahneman taleb duke bezos duflo '
  + 'ernie gandalf vader holmes pippi musk jobs gates huang hastings blakely knight altman branson jackma buffett wuerth vorsitz').split(' '));
const portrait = (id) => (PORTRAITS.has(id) ? `/portraits/${id}.jpg` : '');
let clipSeq = 0;

// Kurzer Impuls auf Geräten mit Vibrationsmotor; respektiert reduzierte Bewegung.
const buzz = (pattern) => { if (!reduced() && navigator.vibrate) { try { navigator.vibrate(pattern); } catch { /* egal */ } } };
document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.btn, [data-seat], .seg button, .tabs button, .person')) buzz(6);
}, { passive: true });

// ------------------------------------------------------------ Halbkreis
// seats: [{id, name, short, hue, changed}]
// opts: {speaking, empty, chairSpeaking, interactive, uid, edges:[{eid, from, to, hue, fresh, latest, kind}]}
// edges sind die Antwortfäden: wer (from) auf wen (to) geantwortet hat. 'vorsitz' und 'user' sind eigene Knoten.
function arcSvg(seats, opts = {}) {
  const uid = `${opts.uid || 'a'}${++clipSeq}`;
  const n = seats.length + (opts.empty || 0);
  const W = 640, cx = 320, cy = 262, R = 214, r = n <= 4 ? 40 : n <= 6 ? 35 : n <= 8 ? 30 : 26;
  const all = [...seats, ...Array.from({ length: opts.empty || 0 }, () => null)];
  const pos = all.map((_, i) => {
    const a = Math.PI + ((i + 1) * Math.PI) / (n + 1);
    return { x: cx + R * Math.cos(a), y: cy + R * Math.sin(a) };
  });
  const node = { vorsitz: { x: cx, y: cy - 38, r: 22 }, user: { x: cx, y: cy + 26, r: 16 } };
  seats.forEach((m, i) => { node[m.id] = { ...pos[i], r: r + 5 }; });

  // Antwortfäden: Bögen durch den Raum über dem Tisch; Wiederholungen fächern sich auf.
  const seen = {};
  const edges = (opts.edges || []).filter((e) => node[e.from] && node[e.to] && e.from !== e.to);
  const usesUser = edges.some((e) => e.from === 'user' || e.to === 'user');
  const edgeEls = edges.map((e) => {
    const a = node[e.from], b = node[e.to];
    const key = [e.from, e.to].sort().join('|');
    const k = (seen[key] = (seen[key] ?? -1) + 1);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    const pull = 0.5 + (k % 4) * 0.13;
    const c = { x: mx + (cx - mx) * pull, y: my + (cy - 20 - my) * pull + (k % 2 ? 14 : 0) };
    const unit = (p, q) => { const dx = q.x - p.x, dy = q.y - p.y, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; };
    const ua = unit(a, c), ub = unit(b, c);
    const s = { x: a.x + ua.x * a.r, y: a.y + ua.y * a.r };
    const t = { x: b.x + ub.x * (b.r + 3), y: b.y + ub.y * (b.r + 3) };
    const d = unit(c, t), p = { x: -d.y, y: d.x };
    const head = `${t.x},${t.y} ${t.x - d.x * 10 + p.x * 5},${t.y - d.y * 10 + p.y * 5} ${t.x - d.x * 10 - p.x * 5},${t.y - d.y * 10 - p.y * 5}`;
    const cls = `edge${e.fresh ? ' fresh' : ''}${e.latest ? ' latest' : ''}${e.kind === 'user' ? ' from-user' : ''}`;
    return `<g class="${cls}" data-edge="${esc(e.eid)}" data-jump="${esc(e.eid)}" style="--eh:${e.hue}">
      <path class="hit" d="M ${s.x} ${s.y} Q ${c.x} ${c.y} ${t.x} ${t.y}"/>
      <path class="thread" pathLength="1" d="M ${s.x} ${s.y} Q ${c.x} ${c.y} ${t.x} ${t.y}"/>
      <polygon class="tip" points="${head}"/>
      ${e.title ? `<title>${esc(e.title)}</title>` : ''}
    </g>`;
  }).join('');

  const table = `<path class="table" d="M ${cx - 158} ${cy - 22} A 158 158 0 0 1 ${cx + 158} ${cy - 22}"/>`;
  const seatEls = all.map((m, i) => {
    const { x, y } = pos[i];
    if (!m) return `<g class="seat empty"><circle class="disc" cx="${x}" cy="${y}" r="${r}"/><text class="nm" x="${x}" y="${y + r + 17}">frei</text></g>`;
    const speaking = opts.speaking === m.id;
    const dim = opts.speaking && !speaking && opts.speaking !== 'all';
    const tag = opts.interactive ? `role="button" tabindex="0" aria-label="${esc(m.name)} direkt ansprechen" data-seat="${esc(m.id)}"` : `aria-label="${esc(m.name)}"`;
    const src = portrait(m.id);
    const face = src
      ? `<clipPath id="cp-${uid}-${i}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath><circle class="disc" cx="${x}" cy="${y}" r="${r}"/><image href="${src}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" clip-path="url(#cp-${uid}-${i})" preserveAspectRatio="xMidYMid slice"/>`
      : `<circle class="disc" cx="${x}" cy="${y}" r="${r}"/><text x="${x}" y="${y}">${esc(initials(m.name))}</text>`;
    return `<g class="seat${speaking || opts.speaking === 'all' ? ' speaking' : ''}${dim ? ' dim' : ''}" ${tag} style="--h:${m.hue};cursor:${opts.interactive ? 'pointer' : 'default'}">
      <polygon class="cone" points="${x - 8},-40 ${x + 8},-40 ${x + 44},${y + 6} ${x - 44},${y + 6}" fill="url(#cone-${uid})"/>
      <g class="puck" style="transform-origin:${x}px ${y}px">
        <circle class="halo" cx="${x}" cy="${y}" r="${r + 7}"/>
        ${face}
        <circle class="ring" cx="${x}" cy="${y}" r="${r}"/>
      </g>
      <text class="nm" x="${x}" y="${y + r + 17}">${esc(short(m))}</text>
      ${m.changed ? `<circle class="changed" cx="${x + 23}" cy="${y - 23}" r="6"><title>hat die Position geändert</title></circle>` : ''}
      <title>${esc(m.name)}${m.stance ? ` – ${esc(m.stance)}` : ''}</title>
    </g>`;
  }).join('');
  const lect = opts.showChair === false ? '' : `<g><rect class="lectern${opts.chairSpeaking ? ' speaking' : ''}" x="${cx - 46}" y="${cy - 52}" width="92" height="28" rx="8"/><text class="lectern-t" x="${cx}" y="${cy - 38}">Vorsitz</text></g>`;
  const you = usesUser ? `<g class="you-node"><circle cx="${cx}" cy="${cy + 26}" r="16"/><text x="${cx}" y="${cy + 26}">Sie</text></g>` : '';
  return `<svg class="arc" viewBox="0 -24 ${W} ${usesUser ? 336 : 312}" role="img" aria-label="Sitzordnung des Rates${edges.length ? ` mit ${edges.length} Antwortfäden` : ''}">
    <defs>
      <linearGradient id="cone-${uid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:0"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:.2"/></linearGradient>
    </defs>
    ${table}<g class="edges">${edgeEls}</g>${lect}${you}${seatEls}
  </svg>`;
}

// Kleine Sitzordnung für die Karten auf der Startseite
function miniArc(members) {
  const n = members.length, cx = 75, cy = 52, R = 40, uid = `m${++clipSeq}`;
  const dots = members.map((m, i) => {
    const a = Math.PI + ((i + 1) * Math.PI) / (n + 1);
    const x = cx + R * Math.cos(a), y = cy + R * Math.sin(a), src = portrait(m.id);
    return src
      ? `<clipPath id="${uid}-${i}"><circle cx="${x}" cy="${y}" r="8.5"/></clipPath><image href="${src}" x="${x - 8.5}" y="${y - 8.5}" width="17" height="17" clip-path="url(#${uid}-${i})" preserveAspectRatio="xMidYMid slice"><title>${esc(m.name)}</title></image><circle cx="${x}" cy="${y}" r="8.5" fill="none" stroke="hsl(${m.hue} 70% 58%)" stroke-width="1.4"/>`
      : `<circle cx="${x}" cy="${y}" r="7" fill="hsl(${m.hue} 55% 60%)"><title>${esc(m.name)}</title></circle>`;
  }).join('');
  return `<svg viewBox="0 0 150 62" aria-hidden="true"><path d="M ${cx - 28} ${cy} A 28 28 0 0 1 ${cx + 28} ${cy}" fill="none" stroke="var(--line-strong)" stroke-width="1.5" stroke-dasharray="2 4" stroke-linecap="round"/>${dots}</svg>`;
}

const avatar = (m, cls = '') => {
  const src = portrait(m ? m.id : 'vorsitz');
  if (src) return `<span class="av img ${m ? '' : 'chair-img'} ${cls}" style="--h:${m ? m.hue : 45};background-image:url(${src})" aria-hidden="true"></span>`;
  return m ? `<span class="av ${cls}" style="--h:${m.hue}" aria-hidden="true">${esc(initials(m.name))}</span>` : `<span class="av chair ${cls}" aria-hidden="true">V</span>`;
};

// ------------------------------------------------------------ Router
async function route() {
  cleanup(); cleanup = () => {};
  document.body.classList.remove('daylight', 'in-room');
  const h = location.hash.slice(1) || '/';
  const navKey = h.startsWith('/s/') ? '/' : h;
  $$('[data-nav]').forEach((a) => { if (a.dataset.nav === navKey) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  try {
    if (!STATUS) await loadStatus();
    if (h === '/' || h === '') await viewHall();
    else if (h === '/neu') await viewConvene();
    else if (h.startsWith('/s/')) await viewSession(decodeURIComponent(h.slice(3)));
    else if (h === '/einrichtung') await viewSetup();
    else main.innerHTML = `<div class="prose"><p class="empty">Diese Seite gibt es nicht. <a href="#/">Zur Startseite</a></p></div>`;
  } catch (err) {
    main.innerHTML = `<div class="prose"><div class="error-box">${esc(err.message)}</div></div>`;
  }
  main.focus({ preventScroll: true });
}
window.addEventListener('hashchange', () => { window.scrollTo(0, 0); route(); });

// ------------------------------------------------------------ Start
async function viewHall() {
  document.title = 'Jedi-Council';
  const { sessions, examples } = await api('sessions');
  const p = STATUS.provider;
  const demoSeats = [
    { id: 'curie', name: 'Marie Curie', hue: 196 }, { id: 'munger', name: 'Charlie Munger', hue: 38 },
    { id: 'gandalf', name: 'Gandalf', short: 'Gandalf', hue: 215 }, { id: 'vorsteherin', name: 'Die Bürovorsteherin', hue: 152 }, { id: 'vader', name: 'Darth Vader', short: 'Vader', hue: 345 }
  ];
  const demoEdges = [
    { eid: 'd1', from: 'curie', to: 'munger', hue: 196 }, { eid: 'd2', from: 'vader', to: 'gandalf', hue: 345 },
    { eid: 'd3', from: 'gandalf', to: 'vader', hue: 215 }, { eid: 'd4', from: 'munger', to: 'vorsteherin', hue: 38, latest: true }
  ];
  const rec = (s) => {
    const due = s.review && !s.journal?.outcome;
    const state = s.example ? '<span class="chip accent">Beispielsitzung</span>'
      : s.status === 'beschlossen' ? (s.journal?.decided ? `<span class="chip ok">${s.journal?.outcome ? 'Ergebnis festgehalten' : 'Entscheidung festgehalten'}</span>` : '<span class="chip ok">Beschluss gefasst</span>')
        : s.status === 'wartet' ? '<span class="chip warn">Rückfrage offen</span>' : s.running ? '<span class="chip accent live"><span class="dot"></span>Rat tagt</span>'
          : s.status === 'unterbrochen' ? '<span class="chip fail">Unterbrochen</span>' : '<span class="chip">Offen</span>';
    return `<li class="record"><a href="#/s/${esc(s.id)}">
      <span class="mini night chamber">${miniArc(s.members)}</span>
      <span class="body">
        <span class="rec-title">${esc(s.title)}</span>
        <span class="rec-rec">${esc(s.recommendation || s.question.slice(0, 180))}</span>
        <span class="rec-meta">${state}<span>${fmtDate(s.createdAt)}</span>${due && !s.example ? `<span>Überprüfen: ${esc(s.review)}</span>` : ''}</span>
      </span>
    </a></li>`;
  };
  main.innerHTML = `<div class="home">
    <section class="hero">
      <div>
        <h1>Worüber soll Ihr Rat entscheiden?</h1>
        <p class="lead">Schildern Sie die Lage in ein paar Sätzen. Ihr Beirat urteilt zuerst unabhängig, streitet dann über die Punkte, an denen es hängt, und beschließt: was Sie morgen tun, was es kostet und welcher Einwand bleibt.</p>
        <form class="ask" id="ask">
          <textarea id="hq" rows="2" aria-label="Ihre Lage" placeholder="Ich suche seit Monaten einen Anwalt für Sozialrecht, es bewirbt sich niemand. Soll ich …">${esc(localStorage.getItem('jc-draft') || '')}</textarea>
          <button class="btn primary lg" type="submit">${p.live ? 'Rat einberufen' : 'Modell einrichten'} ${ic('arrow')}</button>
        </form>
        <div class="ask-meta">
          ${p.live ? `<span class="chip">${ic('lock')}${esc(p.label)}</span><span>Ihre Eingaben gehen an ${esc(p.destination)}.</span>` : '<span class="chip warn">Noch kein Modell eingerichtet</span>'}
          ${examples.length ? `<a href="#/s/${esc(examples[0].id)}">Beispielsitzung ansehen</a>` : ''}
        </div>
      </div>
      <div class="hero-stage night chamber">${arcSvg(demoSeats, { speaking: 'munger', uid: 'hall', edges: demoEdges })}<p class="cap">Charlie Munger antwortet der Bürovorsteherin. Die Linien zeigen, wer wem widerspricht.</p></div>
    </section>
    <div class="sec-head"><h2 id="rec-h">Ihre Beratungen</h2><span class="faint">${sessions.length || ''}</span></div>
    ${sessions.length ? `<ul class="records" aria-labelledby="rec-h">${sessions.map(rec).join('')}</ul>` : '<p class="empty">Noch keine Beratung. Die erste beginnt mit einer Frage, bei der für Sie etwas auf dem Spiel steht.</p>'}
    ${examples.length ? `<div class="sec-head"><h2 id="ex-h">Zum Ausprobieren</h2></div><ul class="records" aria-labelledby="ex-h">${examples.map(rec).join('')}</ul>` : ''}
  </div>`;
  const hq = $('#hq');
  const grow = () => { hq.style.height = 'auto'; hq.style.height = `${Math.min(180, hq.scrollHeight)}px`; };
  hq.addEventListener('input', () => { localStorage.setItem('jc-draft', hq.value); grow(); });
  hq.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) $('#ask').requestSubmit(); });
  grow();
  $('#ask').addEventListener('submit', (e) => {
    e.preventDefault();
    localStorage.setItem('jc-draft', hq.value);
    location.hash = p.live ? '#/neu' : '#/einrichtung';
  });
}

// ------------------------------------------------------------ Rat besetzen
async function viewConvene() {
  document.title = 'Rat einberufen – Jedi-Council';
  if (!LIB) LIB = await api('library');
  else LIB.custom = (await api('library')).custom;
  const { councils } = await api('councils');
  const p = STATUS.provider;
  const st = {
    question: localStorage.getItem('jc-draft') || '',
    selected: [],
    tab: councils.length ? 'beirat' : 'auswahl',
    suggestion: null,
    busy: false
  };
  const allPeople = () => [...LIB.library, ...LIB.custom];
  const isOn = (id) => st.selected.some((m) => m.id === id);
  if (councils.length) st.selected = councils[0].members.slice();
  else st.selected = LIB.defaultCouncil.map((id) => allPeople().find((m) => m.id === id)).filter(Boolean);

  main.innerHTML = `<div class="editor">
    <header class="bar">
      <a class="btn quiet icon" href="#/" aria-label="Zurück zur Startseite">${ic('back')}</a>
      <span class="title">Rat einberufen</span>
      <span class="spacer"></span>
      <span class="hint" id="go-hint"></span>
      <button class="btn primary" id="go">${ic('users')} Rat einberufen</button>
    </header>
    <aside class="panel left" aria-label="Lage und Rahmen">
      <div class="pane">
        <label class="pane-title" for="q">Ihre Lage</label>
        <textarea id="q" class="input situation" placeholder="Was steht an, was bindet Sie, was befürchten Sie? Schreiben Sie es so, wie Sie es einer vertrauten Person erzählen würden.">${esc(st.question)}</textarea>
        <p class="hint">Der Vorsitz fragt nach, wenn eine Angabe die Empfehlung kippen könnte.</p>
      </div>
      <div class="pane">
        <span class="pane-title">Grenzen dieser Sitzung</span>
        <div class="two">
          <div class="field"><label for="lr" class="hint">Höchstens Runden</label><input id="lr" class="input" type="number" min="1" max="8" value="${STATUS.limits.maxRounds}"></div>
          <div class="field"><label for="lc" class="hint">Kostenlimit in USD</label><input id="lc" class="input" type="number" min="0.2" max="20" step="0.5" value="${STATUS.limits.maxCostUsd}"></div>
        </div>
        <p class="hint">Der Vorsitz schließt früher, sobald eine weitere Runde die Empfehlung voraussichtlich nicht mehr ändert.</p>
      </div>
      <div class="pane">
        <span class="pane-title">Anbieter</span>
        <div class="provider-card notice" id="prov"></div>
      </div>
      <div class="pane" id="go-err" hidden></div>
    </aside>
    <section class="stage night chamber" aria-label="Sitzordnung">
      <div class="cast-sheet">
        <div id="cast-arc"></div>
      </div>
    </section>
    <aside class="panel right" aria-label="Mitglieder wählen">
      <div class="tabs" role="tablist">
        <button role="tab" data-tab="beirat">Gespeichert</button>
        <button role="tab" data-tab="vorschlag">Vorschlag</button>
        <button role="tab" data-tab="auswahl">Auswahl</button>
        <button role="tab" data-tab="eigen">Neu</button>
      </div>
      <div class="tabpanel" id="tabpanel" role="tabpanel"></div>
    </aside>
  </div>`;

  const q = $('#q');
  q.addEventListener('input', () => { st.question = q.value; localStorage.setItem('jc-draft', q.value); validate(); });

  function renderProvider() {
    const el = $('#prov');
    el.classList.toggle('ok', Boolean(p.live && p.acknowledged));
    if (!p.live) {
      el.innerHTML = `<span class="label">Kein Modell eingerichtet</span><span>Ohne Modell kann der Rat nicht tagen. Unter <a href="#/einrichtung">Einrichtung</a> steht, wie Sie einen Anbieter verbinden.</span>`;
      return;
    }
    el.innerHTML = `<span class="hint">Ihre Eingaben gehen an</span>
      <span class="dest">${esc(p.destination)}</span>
      <label class="check"><input type="checkbox" id="ack" ${p.acknowledged ? 'checked disabled' : ''}>
        <span>${p.acknowledged ? 'Bestätigt. Lage, Einwürfe und die Profile der Mitglieder werden dorthin gesendet.' : 'Verstanden: Lage, Einwürfe und die Profile der Mitglieder werden an diesen Anbieter gesendet.'}</span></label>`;
    const ack = $('#ack');
    if (!p.acknowledged) ack.addEventListener('change', async () => {
      if (!ack.checked) return;
      STATUS.provider = (await api('ack', { method: 'POST' })).provider;
      Object.assign(p, STATUS.provider);
      renderProvider(); validate(); if (st.tab === 'vorschlag' || st.tab === 'eigen') renderTab();
    });
  }

  function renderArc() {
    const seats = st.selected.map((m) => ({ ...m }));
    $('#cast-arc').innerHTML = arcSvg(seats, { empty: seats.length < 3 ? 3 - seats.length : 0, uid: 'cast' })
      + `<p class="cast-caption">${seats.length ? `${seats.length} ${seats.length === 1 ? 'Sitz' : 'Sitze'} besetzt. Drei gut gewählte Mitglieder können genügen.` : 'Noch niemand am Tisch. Wählen Sie rechts Ihre Mitglieder.'}</p>
      ${seats.length ? `<div class="seated">${seats.map((m) => `<span class="chip">${avatar(m, 'sm')}${esc(m.name)}<button type="button" data-unseat="${esc(m.id)}" aria-label="${esc(m.name)} vom Tisch nehmen">${ic('x')}</button></span>`).join('')}</div>` : ''}`;
    $$('[data-unseat]').forEach((b) => b.addEventListener('click', () => {
      st.selected = st.selected.filter((m) => m.id !== b.dataset.unseat); renderArc(); renderTab(); validate();
    }));
  }

  function personCard(m, contribution) {
    const on = isOn(m.id);
    return `<li class="person${on ? ' on' : ''}" style="--h:${m.hue}">
      ${avatar(m)}
      <span class="who">${esc(m.name)}<small>${esc(KIND[m.kind] || m.kind)}${m.epithet ? `, ${esc(m.epithet)}` : ''}</small></span>
      <button class="btn small toggle" data-toggle="${esc(m.id)}" aria-pressed="${on}">${on ? `${ic('check')} Am Tisch` : 'Berufen'}</button>
      <span class="lens">${esc(m.lens)}</span>
      ${contribution ? `<p class="contrib">${esc(contribution)}</p>` : ''}
      <details><summary>Wie ${esc(short(m))} urteilt</summary><dl>
        <dt>Bemerkt früh</dt><dd>${esc(m.notices)}</dd>
        <dt>Überzeugt durch</dt><dd>${esc(m.convinced_by)}</dd>
        <dt>Unterschätzt</dt><dd>${esc(m.underestimates)}</dd>
        <dt>Ändert die Meinung</dt><dd>${esc(m.changes_mind)}</dd>
        ${m.sample ? `<dt>Klingt etwa so</dt><dd class="sample">${esc(m.sample)}<span class="hint"> (frei formuliert, kein Zitat)</span></dd>` : ''}
        ${m.documented?.length ? `<dt>Dokumentiert</dt><dd>${m.documented.map(esc).join('<br>')}</dd>` : ''}
      </dl></details>
    </li>`;
  }

  function bindToggles(root, pool) {
    $$('[data-toggle]', root).forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.toggle;
      if (isOn(id)) st.selected = st.selected.filter((m) => m.id !== id);
      else {
        if (st.selected.length >= 7) return toast('Mehr als sieben Sitze machen den Rat langsamer, nicht klüger.');
        const m = pool().find((x) => x.id === id);
        if (m) st.selected.push(m);
      }
      renderArc(); renderTab(); validate();
    }));
  }

  function renderTab() {
    $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === st.tab)));
    const el = $('#tabpanel');
    if (st.tab === 'auswahl') {
      const kinds = { alle: 'Alle', real: 'Real', fiktiv: 'Fiktiv', rolle: 'Rollen', unternehmer: 'Unternehmer' };
      el.innerHTML = `<div class="lib-tools">
          <input id="lib-q" class="input" type="search" placeholder="Name oder Blickwinkel suchen …" aria-label="Mitglieder durchsuchen" value="${esc(st.search || '')}">
          <span class="seg" role="group" aria-label="Art">${Object.entries(kinds).map(([k, l]) => `<button type="button" data-kindf="${k}" aria-pressed="${(st.kindFilter || 'alle') === k}">${l}</button>`).join('')}</span>
        </div>
        <ul class="lib" id="lib-list"></ul>
        <p class="hint">Reale Personen sind simulierte Perspektiven. Jeder Beitrag zeigt, ob er sich auf eine dokumentierte Position stützt oder eine Denkweise auf Ihren Fall überträgt.</p>`;
      const list = () => {
        const q = (st.search || '').toLowerCase().trim();
        const kf = st.kindFilter || 'alle';
        const hits = allPeople().filter((m) => (kf === 'alle' || m.kind === kf || (kf === 'unternehmer' && m.group === 'unternehmer'))
          && (!q || [m.name, m.epithet, m.lens, m.notices].join(' ').toLowerCase().includes(q)));
        $('#lib-list').innerHTML = hits.length ? hits.map((m) => personCard(m)).join('') : '<li class="hint">Niemand passt zu dieser Suche. Unter „Neu“ können Sie die Person selbst anlegen.</li>';
        bindToggles($('#lib-list'), allPeople);
      };
      $('#lib-q').addEventListener('input', (e) => { st.search = e.target.value; list(); });
      $$('[data-kindf]', el).forEach((b) => b.addEventListener('click', () => {
        st.kindFilter = b.dataset.kindf;
        $$('[data-kindf]', el).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        list();
      }));
      list();
    } else if (st.tab === 'beirat') {
      el.innerHTML = `${councils.length ? `<ul class="lib">${councils.map((c) => `<li class="person" style="--h:230"><span class="av">${c.members.length}</span><span class="who">${esc(c.name)}<small>${c.members.map((m) => esc(short(m))).join(', ')}</small></span>
          <button class="btn small" data-use="${esc(c.id)}">Einsetzen</button>
          <details><summary>Entfernen</summary><button class="btn small" data-del="${esc(c.id)}" style="margin-top:8px">Beirat „${esc(c.name)}“ löschen</button></details></li>`).join('')}</ul>`
        : '<p class="hint">Noch kein Beirat gespeichert. Stellen Sie unter „Auswahl“ eine Besetzung zusammen und speichern Sie sie hier.</p>'}
        <div class="field"><label for="cn">Aktuelle Besetzung speichern als</label>
        <div style="display:flex;gap:8px"><input id="cn" class="input" placeholder="z. B. Kanzleibeirat"><button class="btn" id="save-c">Speichern</button></div></div>`;
      $$('[data-use]', el).forEach((b) => b.addEventListener('click', () => {
        st.selected = councils.find((c) => c.id === b.dataset.use).members.slice(); renderArc(); validate(); toast('Beirat eingesetzt.');
      }));
      $$('[data-del]', el).forEach((b) => b.addEventListener('click', async () => {
        await api(`councils/${b.dataset.del}`, { method: 'DELETE' });
        councils.splice(councils.findIndex((c) => c.id === b.dataset.del), 1); renderTab();
      }));
      $('#save-c').addEventListener('click', async () => {
        if (!st.selected.length) return toast('Erst Mitglieder berufen.');
        const r = await api('councils', { method: 'POST', body: { name: $('#cn').value || 'Mein Beirat', members: st.selected } });
        councils.push(r.council); renderTab(); toast(`Beirat „${r.council.name}“ gespeichert.`);
      });
    } else if (st.tab === 'vorschlag') {
      const sug = st.suggestion;
      el.innerHTML = `<p class="hint">Der Vorsitz liest Ihre Lage und schlägt eine Besetzung vor, bei der jeder Sitz etwas Eigenes beiträgt.</p>
        <div><button class="btn" id="suggest" ${!p.live || !p.acknowledged ? 'disabled' : ''}>${ic('spark')} ${sug ? 'Neu vorschlagen' : 'Besetzung vorschlagen'}</button></div>
        ${!p.live ? '<p class="hint">Dafür braucht es ein eingerichtetes Modell.</p>' : !p.acknowledged ? '<p class="hint">Bitte links zuerst bestätigen, an welchen Anbieter Ihre Eingaben gehen.</p>' : ''}
        ${sug ? `<p class="reading">${esc(sug.reading)}</p>
          <ul class="lib">${sug.seats.map((s) => personCard(s.member, s.contribution)).join('')}</ul>
          <div><button class="btn primary" id="take-all">Diese Besetzung übernehmen</button></div>` : ''}`;
      $('#suggest').addEventListener('click', async (ev) => {
        if (st.question.trim().length < 20) return toast('Schildern Sie zuerst Ihre Lage.');
        const b = ev.currentTarget;
        b.disabled = true; b.textContent = 'Der Vorsitz liest Ihre Lage …';
        try { st.suggestion = await api('cast', { method: 'POST', body: { question: st.question } }); } catch (e) { toast(e.message); }
        renderTab();
      });
      if (sug) {
        bindToggles(el, () => [...sug.seats.map((s) => s.member), ...allPeople()]);
        $('#take-all').addEventListener('click', () => { st.selected = sug.seats.map((s) => s.member); renderArc(); renderTab(); validate(); toast('Besetzung übernommen.'); });
      }
    } else if (st.tab === 'eigen') {
      el.innerHTML = `<form class="form-grid" id="pf">
        <p class="hint">Eine reale oder historische Person, eine fiktive Figur oder eine Rolle, z. B. „meine Steuerberaterin“. Beschreiben Sie das Urteil, nicht die Biografie.</p>
        <div class="two"><div class="field"><label for="pn">Name</label><input id="pn" class="input" required></div>
        <div class="field"><label for="pk">Art</label><select id="pk" class="input"><option value="rolle">Eigene Rolle</option><option value="real">Reale Person</option><option value="fiktiv">Fiktive Figur</option></select></div></div>
        <div class="field"><label for="ph">Hinweis (optional)</label><input id="ph" class="input" placeholder="z. B. kennt meine Kanzlei seit 15 Jahren"></div>
        <div><button type="button" class="btn" id="draft" ${!p.live || !p.acknowledged ? 'disabled' : ''}>${ic('spark')} Profil entwerfen lassen</button></div>
        ${['lens:Leitfrage', 'notices:Bemerkt früh', 'convinced_by:Überzeugt durch', 'underestimates:Unterschätzt regelmäßig', 'changes_mind:Ändert die Meinung, wenn', 'voice:Ton'].map((f) => { const [k, l] = f.split(':'); return `<div class="field"><label for="p-${k}">${l}</label><textarea id="p-${k}" class="input" rows="2"></textarea></div>`; }).join('')}
        <div class="field"><label for="p-doc">Dokumentierte Positionen (nur reale Personen, je Zeile eine, mit Quelle)</label><textarea id="p-doc" class="input" rows="2"></textarea></div>
        <div><button class="btn primary" type="submit">Speichern und berufen</button></div>
      </form>`;
      $('#draft').addEventListener('click', async (ev) => {
        const name = $('#pn').value.trim();
        if (!name) return toast('Bitte zuerst einen Namen angeben.');
        const b = ev.currentTarget;
        b.disabled = true; b.textContent = 'Profil wird entworfen …';
        try {
          const { member } = await api('persona', { method: 'POST', body: { name, hint: $('#ph').value } });
          $('#pk').value = member.kind;
          for (const k of ['lens', 'notices', 'convinced_by', 'underestimates', 'changes_mind', 'voice']) $(`#p-${k}`).value = member[k] || '';
          $('#p-doc').value = (member.documented || []).join('\n');
          toast('Entwurf eingesetzt. Prüfen und anpassen.');
        } catch (e) { toast(e.message); }
        b.disabled = false; b.innerHTML = `${ic('spark')} Profil entwerfen lassen`;
      });
      $('#pf').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const body = { name: $('#pn').value.trim(), kind: $('#pk').value, epithet: $('#ph').value.trim() };
        for (const k of ['lens', 'notices', 'convinced_by', 'underestimates', 'changes_mind', 'voice']) body[k] = $(`#p-${k}`).value.trim();
        body.documented = $('#p-doc').value.split('\n').map((x) => x.trim()).filter(Boolean);
        if (!body.lens) return toast('Mindestens die Leitfrage ausfüllen.');
        const { member } = await api('members', { method: 'POST', body });
        LIB.custom = LIB.custom.filter((m) => m.id !== member.id).concat(member);
        if (!isOn(member.id)) st.selected.push(member);
        st.tab = 'auswahl'; renderArc(); renderTab(); validate(); toast(`${member.name} sitzt am Tisch.`);
      });
    }
  }

  function validate() {
    const problems = [];
    if (!p.live) problems.push('kein Modell eingerichtet');
    else if (!p.acknowledged) problems.push('Anbieter bestätigen');
    if (st.question.trim().length < 15) problems.push('Lage schildern');
    if (st.selected.length < 2) problems.push('mindestens zwei Mitglieder');
    $('#go').disabled = problems.length > 0;
    $('#go-hint').textContent = problems.length ? `Noch offen: ${problems.join(', ')}` : '';
  }

  $$('.tabs button').forEach((b) => b.addEventListener('click', () => { st.tab = b.dataset.tab; renderTab(); }));
  $('#go').addEventListener('click', async () => {
    const go = $('#go');
    go.disabled = true; go.textContent = 'Der Rat nimmt Platz …';
    try {
      const { session } = await api('sessions', { method: 'POST', body: { question: st.question, members: st.selected, limits: { maxRounds: +$('#lr').value, maxCostUsd: +$('#lc').value } } });
      localStorage.removeItem('jc-draft');
      location.hash = `#/s/${session.id}`;
    } catch (e) {
      const box = $('#go-err');
      box.hidden = false;
      box.innerHTML = `<div class="error-box">${esc(e.message)}</div>`;
      go.innerHTML = `${ic('users')} Rat einberufen`; validate();
    }
  });
  renderProvider(); renderArc(); renderTab(); validate();
  if (!st.question) q.focus();
}

// ------------------------------------------------------------ Beratung
const MOVE = {
  widerspruch: 'widerspricht', neue_option: 'bringt eine neue Option', annahme_pruefen: 'prüft eine Annahme',
  konsequenz: 'zeigt eine Folge', revision: 'revidiert', antwort: 'antwortet', bedingte_zustimmung: 'stimmt unter Bedingung zu',
  gegenprobe: 'macht die Gegenprobe: der stärkste Fall für die verworfene Option'
};
const USERKIND = { fakt: 'Nachtrag', korrektur: 'Korrektur', vertraulich: 'Vertraulich', frage: 'Frage', antwort: 'Antwort', annahme: 'Anweisung' };

async function viewSession(id) {
  let S = null;
  const rendered = new Set();
  let wasDecided = null;
  let composerTarget = 'rat';
  let composerKind = 'fakt';
  let primed = false;
  document.body.classList.add('in-room');

  main.innerHTML = `<div class="room" id="chamber">
    <header class="bar" id="bar"></header>
    <section class="center">
      <div class="room-stage night chamber">
        <div class="inner">
          <div class="headline" id="head"></div>
          <div id="arc"></div>
          <div class="speaking-line" id="speaking" aria-live="polite"></div>
        </div>
      </div>
      <div id="sheet-slot"></div>
      <div class="transcript" id="tx" aria-label="Gesprächsverlauf"></div>
      <div class="composer" id="composer"></div>
    </section>
    <aside class="panel right side" id="rail" aria-label="Stand der Beratung"></aside>
  </div>`;

  const memberOf = (mid) => S.members.find((m) => m.id === mid);
  const nameOf = (mid) => mid === 'vorsitz' ? 'Vorsitz' : mid === 'user' ? 'Sie' : memberOf(mid)?.name || mid;
  const hueOf = (mid) => memberOf(mid)?.hue ?? 230;
  const evById = (eid) => S.events.find((e) => e.id === eid);
  // Fließtext: Verweise wie E11 werden zu Sprungmarken, interne Kennungen (P3, K2 …) in Klammern entfallen.
  const rich = (text) => esc(text)
    .replace(/\s?\((?:(?:[PKAO]\d+)(?:\s*(?:,|\/|und|bis)\s*)?)+\)/g, '')
    .replace(/\[?\b(E\d+)\b\]?/g, (m, eid) => {
      const t = evById(eid);
      if (!t) return m;
      const label = t.type === 'user' ? 'Ihr Einwurf' : t.member === 'vorsitz' ? 'Vorsitz' : short(memberOf(t.member) || { name: t.member });
      return `<button class="eref" data-jump="${eid}" title="Zur Stelle springen">${esc(label)}</button>`;
    });

  // Interne Vorschlagskennungen (P3) durch den Text aus dem Register ersetzen
  const ledgerText = (t) => String(t).replace(/\b(P\d+)\b/g, (m, pid) => (S.ledger || []).find((p) => p.id === pid)?.text || 'einen eigenen früheren Vorschlag');

  // Wer hat auf wen geantwortet? Grundlage für Fäden im Halbkreis, Antwortkarten und Rückverweise.
  const targetNode = (t) => !t ? null : t.type === 'user' ? 'user' : (t.member && t.member !== 'vorsitz') ? t.member : 'vorsitz';
  let lastEdgeSeen;
  function replyEdges() {
    const out = [];
    for (const e of S.events) {
      if (e.type === 'turn') {
        const to = targetNode(evById(e.data.responds_to));
        if (!to || to === e.member) continue;
        out.push({ eid: e.id, from: e.member, to, hue: hueOf(e.member), title: `${nameOf(e.member)} antwortet ${to === 'user' ? 'Ihnen' : to === 'vorsitz' ? 'dem Vorsitz' : nameOf(to)}` });
      } else if (e.type === 'user' && e.data.to && e.data.to !== 'rat' && memberOf(e.data.to)) {
        out.push({ eid: e.id, from: 'user', to: e.data.to, hue: 232, kind: 'user', title: `Sie an ${nameOf(e.data.to)}` });
      }
    }
    const last = out[out.length - 1];
    if (last) {
      last.latest = true;
      last.fresh = lastEdgeSeen !== undefined && last.eid !== lastEdgeSeen;
    }
    return out;
  }
  function repliesTo(eid) {
    return S.events.filter((x) => x.type === 'turn' && x.data.responds_to === eid);
  }

  function latestStances() {
    return S.members.map((m) => {
      const own = S.events.filter((e) => e.member === m.id && (e.type === 'position' || e.type === 'turn'));
      const last = own[own.length - 1];
      return { ...m, stance: last?.data.stance || '', changed: own.some((e) => e.type === 'turn' && e.data.position_changed) };
    });
  }

  function speakingInfo() {
    const r = S.run;
    if (!S.running || !r) return null;
    if (r.step?.startsWith('turn')) {
      const t = S.plan?.turns?.find((x) => !x.done);
      const mid = r.member || t?.member_id;
      return { who: mid, text: `<b>${esc(nameOf(mid))}</b> hat das Wort`, question: t?.question, respondTo: t?.respond_to };
    }
    if (r.step === 'positions') return { who: 'all', text: 'Die Mitglieder urteilen unabhängig voneinander' };
    if (r.step?.startsWith('frame')) return { who: 'chair', text: '<b>Vorsitz</b> verdichtet Ihre Lage' };
    if (r.step?.startsWith('mod')) return { who: 'chair', text: '<b>Vorsitz</b> ordnet die Streitpunkte' };
    if (r.step?.startsWith('decision')) return { who: 'chair', text: '<b>Vorsitz</b> formuliert den Beschluss' };
    if (r.step?.startsWith('minority')) return { who: S.decision?.minority_member, text: `<b>${esc(nameOf(S.decision?.minority_member))}</b> formuliert das Minderheitsvotum` };
    return null;
  }

  function statusChip() {
    if (S.example) return '<span class="chip accent">Beispielsitzung</span>';
    if (S.running) return '<span class="chip accent live"><span class="dot"></span>Der Rat tagt</span>';
    return ({
      wartet: '<span class="chip warn">Rückfrage offen</span>', beschlossen: '<span class="chip ok">Beschluss gefasst</span>',
      angehalten: '<span class="chip">Angehalten</span>', unterbrochen: '<span class="chip fail">Unterbrochen</span>'
    }[S.status] || '<span class="chip">Bereit</span>');
  }

  function renderHead() {
    document.title = `${S.title || 'Beratung'} – Jedi-Council`;
    $('#bar').innerHTML = `<a class="btn quiet icon" href="#/" aria-label="Zurück zur Startseite">${ic('back')}</a>
      <span class="title">${esc(S.title || 'Neue Beratung')}</span>
      ${statusChip()}
      <span class="spacer"></span>
      <span class="meta"><span title="Runden">Runde ${S.round}/${S.limits.maxRounds}</span><span title="Kosten (Listenpreis)">${fmtUsd(S.usage.costUsd)} von ${fmtUsd(S.limits.maxCostUsd)}</span></span>
      <button class="btn quiet icon rail-toggle" data-rail aria-label="Stand der Beratung">${ic('panel')}</button>`;
    $('[data-rail]', $('#bar')).addEventListener('click', () => $('#rail').classList.toggle('open'));
    $('#head').innerHTML = `${S.example ? '<div class="notice example-banner">Aufgezeichnete Beispielsitzung mit einem Live-Modell. Nur zum Ansehen.</div>' : ''}
      <p class="decision-q">${S.frame ? 'Die Entscheidung' : 'Ihre Lage'}</p>
      <h1>${esc(S.frame?.decision || S.question.slice(0, 220))}</h1>`;
  }

  function renderArc() {
    const sp = speakingInfo();
    const edges = replyEdges();
    $('#arc').innerHTML = arcSvg(latestStances(), { speaking: sp && sp.who !== 'chair' ? sp.who : null, chairSpeaking: sp?.who === 'chair', interactive: !S.example && S.status !== 'beschlossen', uid: 'live', edges });
    lastEdgeSeen = edges[edges.length - 1]?.eid ?? null;
    $('#speaking').innerHTML = sp ? sp.text : (S.status === 'beschlossen' ? 'Der Rat hat beschlossen.' : (!S.example && S.status !== 'beschlossen' ? '<span class="faint">Tippen Sie auf einen Sitz, um ein Mitglied direkt anzusprechen.</span>' : ''));
    $$('[data-seat]', $('#arc')).forEach((g) => {
      const act = () => { composerTarget = g.dataset.seat; renderComposer(true); };
      g.addEventListener('click', act);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
    });
  }

  function basisTag(d, m) {
    if (!d.basis) return '';
    const map = { dokumentiert: 'stützt sich auf Dokumentiertes', übertragen: 'übertragene Denkweise', fiktiv: 'fiktive Figur', rolle: 'Rolle' };
    const title = d.basis_note || (d.basis === 'übertragen' ? `Simulierte Perspektive: die Denkweise von ${m?.name} auf Ihren Fall übertragen, keine dokumentierte Äußerung.` : 'Simulierte Perspektive');
    return `<span class="basis" title="${esc(title)}">${esc(map[d.basis] || d.basis)}${d.basis === 'dokumentiert' && d.basis_note ? `: ${esc(d.basis_note)}` : ''}</span>`;
  }

  function refLine(eid, quote) {
    const t = evById(eid);
    if (!t) return '';
    const node = targetNode(t);
    const tm = memberOf(node);
    const who = node === 'user' ? 'Ihren Einwurf' : node === 'vorsitz' ? 'den Vorsitz' : nameOf(node);
    const av = node === 'user' ? '<span class="av sm you" aria-hidden="true">Sie</span>' : avatar(tm, 'sm');
    return `<button class="ref" data-jump="${esc(eid)}" style="--th:${tm?.hue ?? 232}">${av}<span class="ref-t"><span class="to">antwortet ${esc(who)}${t.type === 'position' ? ', Ersteinschätzung' : ''}</span>${quote ? `<span class="q">„${esc(quote)}“</span>` : ''}</span></button>`;
  }
  const echoSlot = (eid) => `<div class="echo" data-echo="${esc(eid)}"></div>`;

  function eventHtml(e) {
    const m = memberOf(e.member);
    switch (e.type) {
      case 'frame': {
        const f = e.data;
        const again = S.events.filter((x) => x.type === 'frame').indexOf(e) > 0;
        return `<div class="phase">${again ? 'Neu verdichtet' : 'Verdichtung durch den Vorsitz'}</div><div class="ev card frame-card" id="ev-${e.id}">
          <h3>${esc(f.decision)}</h3>
          ${f.premise_check ? `<p class="premise">${esc(f.premise_check)}</p>` : ''}
          <dl>
            ${f.bottleneck_hypothesis ? `<dt>Vermuteter Engpass</dt><dd>${esc(f.bottleneck_hypothesis)}</dd>` : ''}
            <dt>Optionen</dt><dd><ul class="opts">${(f.options || []).map((o) => `<li>${esc(o.label)}${o.from_user ? '' : ' <span class="chip accent" style="height:20px;font-size:11.5px">vom Rat ergänzt</span>'}</li>`).join('')}</ul></dd>
            ${f.goals?.length ? `<dt>Ziele</dt><dd>${f.goals.map(esc).join('; ')}</dd>` : ''}
            ${f.deadline ? `<dt>Frist</dt><dd>${esc(f.deadline)}</dd>` : ''}
            ${f.room ? `<dt>Spielraum</dt><dd>${esc(f.room)}</dd>` : ''}
            ${f.reversibility ? `<dt>Umkehrbarkeit</dt><dd>${esc(f.reversibility)}</dd>` : ''}
            ${f.stakes ? `<dt>Einsatz</dt><dd>${esc(f.stakes)}${f.stakes_reason ? `: ${esc(f.stakes_reason)}` : ''}</dd>` : ''}
            ${f.assumptions?.length ? `<dt>Annahmen</dt><dd>${f.assumptions.map((a) => esc(a.text)).join('<br>')}</dd>` : ''}
          </dl></div>`;
      }
      case 'question':
        return `<div class="ev card question-card" id="ev-${e.id}"><h3>Der Vorsitz fragt nach, bevor der Rat urteilt</h3><ol>${e.data.questions.map((q) => `<li>${esc(q.question)}<div class="why">Warum das zählt: ${esc(q.why_it_could_flip)}</div></li>`).join('')}</ol>
          ${S.status === 'wartet' && !S.example ? '<p class="why" style="margin-top:10px">Antworten Sie unten oder lassen Sie den Rat mit einer Annahme arbeiten.</p>' : ''}</div>`;
      case 'chair': {
        const prev = S.events.filter((x) => x.type === 'chair' && x.data.round === e.data.round).indexOf(e) > 0;
        return `${prev ? '' : `<div class="phase">Runde ${e.data.round}</div>`}<div class="ev msg chair" id="ev-${e.id}">${avatar(null)}<div>
          <div class="msg-head"><span class="name">Vorsitz</span></div>
          <p class="body">${rich(e.data.remark)}</p>
          ${e.data.next === 'decide' ? `<div class="closing">Der Vorsitz schließt die Debatte: ${rich(e.data.why)}</div>` : ''}</div></div>`;
      }
      case 'turn': {
        const d = e.data;
        return `<article class="ev msg contrib${d.move === 'gegenprobe' ? ' steel' : ''}" id="ev-${e.id}" data-target="${esc(d.responds_to || '')}" style="--h:${m?.hue ?? 230}">${avatar(m)}<div>
          <header class="msg-head"><span class="name">${esc(m?.name || e.member)}</span><span class="move">${esc(MOVE[d.move] || d.move)}</span>${basisTag(d, m)}</header>
          <div class="bubble">
            ${refLine(d.responds_to, d.target_quote)}
            <p class="body">${rich(d.text)}</p>
            ${d.position_changed ? `<div class="change"><b>Ändert die Position.</b> ${rich(d.change_note)}</div>` : ''}
            ${d.withdraws ? `<div class="withdraw"><b>Zieht zurück:</b> ${rich(ledgerText(d.withdraws))}</div>` : ''}
            <div class="stance">Haltung jetzt: <b>${esc(d.stance)}</b></div>
          </div>${echoSlot(e.id)}</div>
        </article>`;
      }
      case 'user': {
        const cmd = e.data.kind === 'annahme';
        return `<div class="ev user-ev${cmd ? ' cmd' : ''}" id="ev-${e.id}"><div class="who">Sie${e.data.to && e.data.to !== 'rat' ? ` an ${esc(nameOf(e.data.to))}` : ''}${!cmd ? `, ${esc(USERKIND[e.data.kind] || 'Einwurf')}` : ''}</div><p class="body">${esc(e.data.text)}</p>${echoSlot(e.id)}</div>`;
      }
      case 'system':
        return `<p class="ev sysmsg" id="ev-${e.id}">${esc(e.data.text)}</p>`;
      case 'decision':
        return `<div class="phase">Beschluss</div><p class="ev sysmsg" id="ev-${e.id}"><span>Der Vorsitz hat beschlossen${e.data.reason ? ` (${esc(e.data.reason)})` : ''}.</span><button class="btn small" data-top>Zum Beschluss</button></p>`;
      case 'minority':
        return `<article class="ev msg contrib" id="ev-${e.id}">${avatar(m)}<div><header class="msg-head"><span class="name">${esc(m?.name)}</span><span class="move">Minderheitsvotum</span></header><div class="bubble"><p class="body">${rich(e.data.text)}</p><div class="stance">Würde zustimmen, wenn: <b>${esc(e.data.would_accept_if)}</b></div></div></div></article>`;
      default: return '';
    }
  }

  function positionsBlock() {
    const pos = S.events.filter((e) => e.type === 'position');
    const all = pos.length === S.members.length;
    const cards = S.members.map((m) => {
      const e = pos.find((x) => x.member === m.id);
      if (!all) return `<div class="pos sealed">${avatar(m)}<span><b>${esc(m.name)}</b><br>${e ? 'Urteil liegt verdeckt vor' : 'urteilt noch …'}</span></div>`;
      const d = e.data;
      return `<div class="pos reveal" id="ev-${e.id}" style="--h:${m.hue}">
        <div class="top">${avatar(m)}<div><div class="name">${esc(m.name)}</div>${basisTag(d, m)}</div></div>
        <div class="st">${esc(d.stance)}</div>
        <p class="body">${esc(d.reasoning)}</p>
        <div class="claim"><span>Hängt an</span>${esc(d.key_claim)}</div>
        <div class="claim"><span>Würde umdenken, wenn</span>${esc(d.would_change_mind_if)}</div>
        ${echoSlot(e.id)}
      </div>`;
    }).join('');
    return `<div class="phase">Unabhängige Ersteinschätzungen${all ? '' : ', verdeckt abgegeben'}</div><div class="positions">${cards}</div>`;
  }

  function renderTranscript() {
    const tx = $('#tx');
    const nearBottom = window.innerHeight + window.scrollY > document.body.scrollHeight - 320;
    let added = false;
    // Ersteinschätzungen als eigener Block, alles andere wird angehängt (der Verlauf ist append-only).
    tx.querySelector('#thinking')?.remove();
    tx.querySelector('#err')?.remove();
    const ensurePosBlock = () => {
      if ($('#pos-block')) return;
      const div = document.createElement('div');
      div.id = 'pos-block';
      tx.appendChild(div);
    };
    for (const e of S.events) {
      if (e.type === 'position') { ensurePosBlock(); continue; }
      if (rendered.has(e.id)) continue;
      tx.insertAdjacentHTML('beforeend', eventHtml(e));
      rendered.add(e.id);
      added = true;
    }
    if (S.run?.step === 'positions') ensurePosBlock();
    const blk = $('#pos-block');
    if (blk) {
      const sig = S.events.filter((e) => e.type === 'position').map((e) => e.id).join(',') + (S.run?.step === 'positions');
      if (blk.dataset.sig !== sig) { blk.innerHTML = positionsBlock(); blk.dataset.sig = sig; added = true; }
    }
    // Denkt nach / Fehler
    const sp = speakingInfo();
    if (sp && sp.who !== 'all') {
      tx.insertAdjacentHTML('beforeend', `<div id="thinking" class="thinking"><span class="dots3" aria-hidden="true"><i></i><i></i><i></i></span><span>${sp.text.replace(/<\/?b>/g, '')} …${sp.question ? `<br><span class="q">Frage des Vorsitzes: ${esc(sp.question)}</span>` : ''}</span></div>`);
    }
    if (!S.running && (S.error || S.status === 'angehalten' || S.status === 'unterbrochen' || (S.status === 'bereit' && S.events.length))) {
      if (!S.example && S.status !== 'beschlossen' && S.status !== 'wartet') {
        tx.insertAdjacentHTML('beforeend', `<div id="err" class="err-card"><div>${esc(S.error?.message || 'Die Beratung ist angehalten.')}</div><div><button class="btn primary small" data-resume>${ic('play')} Fortsetzen</button></div></div>`);
      }
    }
    $$('[data-resume]', tx).forEach((b) => b.addEventListener('click', () => command('resume')));
    // Rückverweise: wer hat auf diesen Beitrag geantwortet?
    $$('[data-echo]', tx).forEach((slot) => {
      const reps = repliesTo(slot.dataset.echo);
      const html = reps.length ? `<span class="lbl">${reps.length === 1 ? 'Darauf antwortet' : 'Darauf antworten'}</span>${reps.map((r) => `<button class="echo-b" data-jump="${esc(r.id)}" style="--h:${hueOf(r.member)}">${avatar(memberOf(r.member), 'xs')}${esc(short(memberOf(r.member) || { name: r.member }))}</button>`).join('')}` : '';
      if (slot.innerHTML !== html) slot.innerHTML = html;
    });
    if (added && primed && S.running) buzz(12);
    primed = true;
    if (added && nearBottom && !S.decision) {
      const last = tx.lastElementChild;
      last?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'end' });
    }
  }

  function renderRail() {
    const f = S.frame;
    const ledger = S.ledger || [];
    $('#rail').innerHTML = `<button class="btn small quiet close-rail" data-close-rail>${ic('x')} Schließen</button>
      ${f ? `<section><h2>Die Entscheidung</h2><p class="decision-text">${esc(f.decision)}</p></section>` : ''}
      ${replyEdges().length ? `<section class="web"><h2>Wer wem antwortet</h2><div class="web-stage night chamber">${arcSvg(latestStances(), { uid: 'web', edges: replyEdges().map((x) => ({ ...x, fresh: false })) })}</div><p class="hint">Jede Linie ist ein Beitrag. Fahren Sie über einen Beitrag, um seine Linie zu sehen, oder klicken Sie eine Linie an.</p></section>` : ''}
      ${S.cruxes?.length ? `<section><h2>Strittig</h2><ul>${S.cruxes.map((c) => `<li class="crux${c.status === 'geklärt' ? ' done' : ''}"><span>${c.status === 'geklärt' ? '<span class="sr-only">Geklärt: </span>' : ''}${esc(c.text)}</span><span class="between">${esc(c.between.length > 2 ? `zwischen ${c.between.slice(0, -1).map(nameOf).join(', ')} und ${nameOf(c.between[c.between.length - 1])}` : c.between.map(nameOf).join(' gegen '))}</span></li>`).join('')}</ul></section>` : ''}
      <section><h2>Haltungen</h2><ul>${latestStances().map((m) => `<li class="holding">${avatar(m, 'sm')}<span><b>${esc(m.name)}</b>${m.changed ? '<span class="chg">hat umgedacht</span>' : ''}</span><small>${esc(m.stance || 'noch kein Urteil')}</small></li>`).join('')}</ul></section>
      ${ledger.length ? `<section class="ledger"><h2>Vorschläge</h2><ul>${ledger.map((p) => `<li><span class="${esc(p.status)}">${esc(p.text)}</span><span class="st">${esc(nameOf(p.by))}, ${esc(p.status)}${p.reason ? `: ${esc(p.reason)}` : ''}</span></li>`).join('')}</ul></section>` : ''}
      <section><h2>Verbrauch</h2><p class="cost">${S.usage.calls} Modellaufrufe, ${fmtUsd(S.usage.costUsd)}${S.provider?.id === 'claude-cli' ? '<br>Listenpreis, abgerechnet über Ihr Claude-Konto' : ''}${S.provider?.model ? `<br>${esc(S.provider.label)}, ${esc(S.provider.model)}` : ''}</p></section>`;
    $('[data-close-rail]').addEventListener('click', () => $('#rail').classList.remove('open'));
  }

  function srcButtons(ids) {
    if (!ids?.length) return '';
    return `<span class="src">${ids.map((eid) => {
      const e = evById(eid);
      if (!e) return '';
      const where = e.type === 'user' ? 'Ihr Einwurf' : `${nameOf(e.member)}${e.type === 'position' ? ', Ersteinschätzung' : ''}`;
      return `<button data-jump="${esc(eid)}" title="Zur Stelle im Gespräch springen">${esc(where)}</button>`;
    }).join('')}</span>`;
  }

  const CROP = '<svg viewBox="0 0 22 22"><path d="M11 0v22M0 11h22"/><circle cx="11" cy="11" r="5"/></svg>';

  function renderSheet() {
    const slot = $('#sheet-slot');
    const d = S.decision;
    if (!d) { slot.innerHTML = ''; slot.className = ''; document.body.classList.remove('daylight'); return; }
    const arrive = wasDecided === false;
    if (arrive) buzz([30, 60, 90]);
    document.body.classList.add('daylight');
    slot.className = 'decision-stage night chamber sealed';
    const mm = d.minority && memberOf(d.minority.member);
    const j = S.journal || {};
    slot.innerHTML = `<article class="sheet${arrive ? ' arrive' : ''}" id="sheet" aria-labelledby="reco">
      <span class="crop tl">${CROP}</span><span class="crop tr">${CROP}</span><span class="crop bl">${CROP}</span><span class="crop br">${CROP}</span>
      <span class="bleed" aria-hidden="true">Beschluss ${esc(S.id)}</span>
      <span class="colorbar" aria-hidden="true"><i style="background:#00a3e0"></i><i style="background:#e5007e"></i><i style="background:#ffe500"></i><i style="background:#15161c"></i></span>
      <p class="kicker"><span>Beschluss des Rates vom ${fmtDate(d.at)}</span><span class="chip">Zuversicht ${esc(d.confidence)}</span>${S.example ? '<span class="chip">Beispielsitzung</span>' : ''}</p>
      <h2 class="reco" id="reco">${rich(d.recommendation)}</h2>
      <div class="grid">
        <div class="blk wide first"><h3>Als Erstes</h3><p>${rich(d.first_step)}</p>${d.defer?.length ? `<h3 style="margin-top:14px">Kann bewusst warten</h3><ul>${d.defer.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
        <div class="blk"><h3>Den Ausschlag gab</h3><p>${rich(d.decisive.text)}</p>${srcButtons(d.decisive.sources)}</div>
        <div class="blk"><h3>Ernsthaft erwogen: ${esc(d.alternative.option)}</h3><p>${rich(d.alternative.why_not)}</p>${srcButtons(d.alternative.sources)}</div>
        ${d.open_tradeoff ? `<div class="blk wide price"><h3>Der Preis dieser Entscheidung</h3><p>${rich(d.open_tradeoff)}</p></div>` : ''}
        ${mm ? `<div class="blk wide minority" style="--h:${mm.hue}"><div class="who">Minderheitsvotum von ${esc(mm.name)}</div><p>${rich(d.minority.text)}</p><p class="accept">Würde zustimmen, wenn: ${esc(d.minority.would_accept_if)}</p></div>`
          : d.minority_member && S.running ? `<div class="blk wide minority"><p class="accept">${esc(nameOf(d.minority_member))} formuliert das Minderheitsvotum …</p></div>` : ''}
        <div class="blk"><h3>Was Sie wirklich bindet</h3><p>${rich(d.binding_resource)}</p></div>
        <div class="blk"><h3>Woran es scheitern könnte</h3><p>${rich(d.failure_risk.text)}</p>${srcButtons(d.failure_risk.sources)}</div>
        <div class="blk"><h3>Was den Rat umstimmen würde</h3><p>${rich(d.would_change_mind)}</p></div>
        <div class="blk"><h3>Überprüfen: ${esc(d.review.when)}</h3>${d.review.signals?.length ? `<ul>${d.review.signals.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>
        ${d.experiment?.design ? `<div class="blk wide"><h3>Der kleine Versuch</h3><p>${rich(d.experiment.design)}</p><p style="margin-top:6px"><b>Dauer:</b> ${esc(d.experiment.duration)}. <b>Erfolgreich, wenn:</b> ${esc(d.experiment.success_criterion)}</p></div>` : ''}
        ${d.user_input_effect?.text ? `<div class="blk wide"><h3>Was Ihre Einwürfe verändert haben</h3><p>${rich(d.user_input_effect.text)}</p>${srcButtons(d.user_input_effect.sources)}</div>` : ''}
        ${d.assumptions?.length ? `<div class="blk wide"><h3>Benutzte Annahmen</h3><ul>${d.assumptions.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      </div>
    </article>
    <section class="journal" aria-labelledby="jh">
      <h3 id="jh">Ihr Protokoll</h3>
      ${S.example ? '<p class="hint">In Ihren eigenen Beratungen halten Sie hier fest, was Sie entschieden haben und was tatsächlich passiert ist.</p>' : `
      <div class="field"><label for="j-dec">Was ich entschieden habe${j.decidedAt ? ` <span class="hint">(${fmtDate(j.decidedAt)})</span>` : ''}</label><textarea id="j-dec" class="input" rows="2">${esc(j.decided)}</textarea></div>
      <div class="field"><label for="j-out">Was tatsächlich passiert ist${j.outcomeAt ? ` <span class="hint">(${fmtDate(j.outcomeAt)})</span>` : ''}</label><textarea id="j-out" class="input" rows="2" placeholder="Später ausfüllen, z. B. zum Überprüfungstermin.">${esc(j.outcome)}</textarea></div>
      <div class="verdict"><span class="hint">Lag der Rat richtig?</span><span class="seg">${['richtig', 'teilweise', 'falsch'].map((v) => `<button type="button" data-verdict="${v}" aria-pressed="${j.verdict === v}">${v}</button>`).join('')}</span></div>
      <div><button class="btn primary" id="j-save">Festhalten</button></div>`}
    </section>
    ${S.decisions?.length ? S.decisions.map((old) => `<div class="superseded">Früherer Beschluss, ersetzt nach neuer Information: „${esc(old.recommendation)}“</div>`).join('') : ''}`;
    $$('[data-verdict]', slot).forEach((b) => b.addEventListener('click', () => { $$('[data-verdict]', slot).forEach((x) => x.setAttribute('aria-pressed', String(x === b && x.getAttribute('aria-pressed') !== 'true'))); }));
    $('#j-save')?.addEventListener('click', async () => {
      const verdict = $$('[data-verdict]', slot).find((b) => b.getAttribute('aria-pressed') === 'true')?.dataset.verdict || '';
      await api(`sessions/${S.id}/journal`, { method: 'POST', body: { decided: $('#j-dec').value, outcome: $('#j-out').value, verdict } });
      toast('Im Protokoll festgehalten.');
    });
    if (!$('#protocol-title')) $('#tx').insertAdjacentHTML('beforebegin', '<h2 class="protocol-title" id="protocol-title">Verlauf der Beratung</h2>');
    if (arrive) setTimeout(() => $('#sheet')?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' }), 300);
  }

  function renderComposer(focus = false) {
    const c = $('#composer');
    if (S.example) {
      c.innerHTML = `<div class="composer-inner"><div class="notice">Dies ist eine aufgezeichnete Beispielsitzung. Eingreifen können Sie in Ihren eigenen Beratungen. <a href="#/neu">Rat einberufen</a></div></div>`;
      return;
    }
    const decided = S.status === 'beschlossen';
    const waiting = S.status === 'wartet';
    const keep = $('#cx')?.value || '';
    const ph = waiting ? 'Ihre Antwort an den Vorsitz …'
      : decided ? 'Neue Information? Der Rat berät dann erneut …'
        : composerTarget !== 'rat' ? `An ${nameOf(composerTarget)} …`
          : { fakt: 'Dazwischengehen: eine Zahl, eine Randbedingung, ein Einwand …', korrektur: 'Was stimmt nicht? …', vertraulich: 'Vertrauliche Randbedingung (wird im Beschluss nicht zitiert) …', frage: 'Ihre Frage an den Rat …' }[composerKind];
    c.innerHTML = `<div class="composer-inner">
      ${!waiting && !decided ? `<div class="kinds" role="group" aria-label="Art des Einwurfs"><span class="seg">${Object.entries({ fakt: 'Nachtrag', korrektur: 'Korrektur', vertraulich: 'Vertraulich', frage: 'Frage' }).map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${composerKind === k}">${l}</button>`).join('')}</span></div>` : ''}
      <form id="cf">
        <select id="ct" aria-label="Adressat" ${waiting ? 'disabled' : ''}>
          <option value="rat">${waiting ? 'An den Vorsitz' : 'An den Rat'}</option>
          ${S.members.map((m) => `<option value="${esc(m.id)}" ${composerTarget === m.id ? 'selected' : ''}>An ${esc(m.name)}</option>`).join('')}
        </select>
        <textarea id="cx" rows="1" placeholder="${esc(ph)}" aria-label="Ihr Einwurf">${esc(keep)}</textarea>
        <button class="btn primary send" type="submit" aria-label="Senden">${ic('up')}</button>
      </form>
      <div class="actions">
        <div class="grp">
          ${waiting ? `<button class="btn small" data-cmd="assume">${ic('check')} Mit Annahme arbeiten</button>` : ''}
          ${!decided && !waiting ? `<button class="btn small" data-cmd="decide">${ic('stamp')} Beschluss jetzt</button><button class="btn small" data-cmd="deepen">${ic('layers')} Vertiefen</button>` : ''}
          ${S.running ? `<button class="btn small quiet" data-cmd="pause">${ic('pause')} Anhalten</button>` : (!decided && !waiting && S.events.length ? `<button class="btn small quiet" data-cmd="resume">${ic('play')} Fortsetzen</button>` : '')}
        </div>
      </div>
    </div>`;
    const ta = $('#cx');
    const grow = () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(160, ta.scrollHeight)}px`; };
    ta.addEventListener('input', grow); grow();
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#cf').requestSubmit(); } });
    $('#ct').addEventListener('change', (e) => { composerTarget = e.target.value; });
    $$('[data-kind]', c).forEach((b) => b.addEventListener('click', () => { composerKind = b.dataset.kind; renderComposer(true); }));
    $$('[data-cmd]', c).forEach((b) => b.addEventListener('click', () => command(b.dataset.cmd)));
    $('#cf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = ta.value.trim();
      if (!text) return;
      ta.value = '';
      try {
        await api(`sessions/${S.id}/input`, { method: 'POST', body: { text, to: composerTarget, kind: composerKind } });
        toast(decided ? 'Der Rat berät mit der neuen Information erneut.' : S.running ? 'Eingeworfen. Der Vorsitz greift es nach dem laufenden Beitrag auf.' : 'Eingeworfen.');
        composerTarget = 'rat'; composerKind = 'fakt';
      } catch (err) { ta.value = text; toast(err.message); }
    });
    if (focus) ta.focus();
  }

  async function command(cmd) {
    try {
      await api(`sessions/${S.id}/command`, { method: 'POST', body: { cmd } });
      if (cmd === 'pause') toast('Angehalten. Der laufende Beitrag wird verworfen, nicht gespeichert.');
    } catch (e) { toast(e.message); }
  }

  // Sprungmarken: vom Beschluss zur Stelle im Gespräch
  const onJump = (e) => {
    const j = e.target.closest('[data-jump]');
    if (j) {
      const el = document.getElementById(`ev-${j.dataset.jump}`);
      if (el) {
        el.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'center' });
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 2200);
        $('#rail').classList.remove('open');
      }
    }
    if (e.target.closest('[data-top]')) $('#sheet')?.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
  };
  main.addEventListener('click', onJump);
  const lit = new Set();
  const unlight = () => { lit.forEach((el) => el.classList.remove('hl', 'is-target')); lit.clear(); $('#chamber')?.classList.remove('tracing'); };
  const onOver = (e) => {
    const edge = e.target.closest('[data-edge]');
    const ev = e.target.closest('.ev[id^="ev-"], .pos[id^="ev-"]');
    const eid = edge ? edge.dataset.edge : ev?.id.slice(3);
    if (eid && lit.size && [...lit].some((el) => el.dataset.edge === eid || el.id === `ev-${eid}`)) return;
    unlight();
    if (!eid) return;
    $$(`[data-edge="${CSS.escape(eid)}"]`).forEach((el) => { el.classList.add('hl'); lit.add(el); });
    const own = document.getElementById(`ev-${eid}`);
    if (edge && own) { own.classList.add('hl'); lit.add(own); }
    const tgt = own?.dataset.target && document.getElementById(`ev-${own.dataset.target}`);
    if (tgt) { tgt.classList.add('is-target'); lit.add(tgt); }
    if (lit.size) $('#chamber')?.classList.add('tracing');
  };
  const onLeave = () => unlight();
  main.addEventListener('mouseover', onOver);
  main.addEventListener('mouseleave', onLeave);

  function update(s) {
    const prevComposerKey = S ? `${S.status}|${S.running}|${S.example}` : '';
    S = s;
    if (wasDecided === null) wasDecided = Boolean(s.decision);
    renderHead(); renderArc(); renderTranscript(); renderRail();
    const decidedNow = Boolean(s.decision);
    const sheetKey = JSON.stringify([s.decision?.at, s.decision?.minority, s.running, s.journal?.decidedAt, s.journal?.outcomeAt]);
    if ($('#sheet-slot').dataset.key !== sheetKey) {
      // Protokollfelder nicht überschreiben, während jemand tippt
      if (!(document.activeElement && document.activeElement.closest('.journal'))) { renderSheet(); $('#sheet-slot').dataset.key = sheetKey; }
    }
    if (!decidedNow) $('#protocol-title')?.remove();
    wasDecided = decidedNow;
    const key = `${s.status}|${s.running}|${s.example}`;
    if (key !== prevComposerKey) renderComposer();
  }

  const first = await api(`sessions/${encodeURIComponent(id)}`);
  wasDecided = Boolean(first.session.decision);
  update(first.session);
  cleanup = () => { main.removeEventListener('click', onJump); main.removeEventListener('mouseover', onOver); main.removeEventListener('mouseleave', onLeave); document.body.classList.remove('daylight', 'in-room'); };
  if (first.session.example) return;
  // Live-Verbindung; nach Neuladen oder Verbindungsabbruch holt der Browser den Stand neu.
  const es = new EventSource(`/api/sessions/${encodeURIComponent(id)}/stream`);
  es.onmessage = (m) => update(JSON.parse(m.data));
  cleanup = () => { es.close(); main.removeEventListener('click', onJump); main.removeEventListener('mouseover', onOver); main.removeEventListener('mouseleave', onLeave); document.body.classList.remove('daylight', 'in-room'); };
}

// ------------------------------------------------------------ Einrichtung
async function viewSetup() {
  document.title = 'Einrichtung – Jedi-Council';
  await loadStatus();
  const p = STATUS.provider;
  main.innerHTML = `<div class="prose">
    <h1>Einrichtung</h1>
    <div class="notice"><b>Aktueller Anbieter:</b> ${esc(p.label)}${p.model ? `, Modell ${esc(p.model)}` : ''}.<br>
    ${p.live ? `Ihre Eingaben gehen an: ${esc(p.destination)}.${p.acknowledged ? ' Sie haben das bestätigt.' : ' Vor der ersten Sitzung bitten wir um Bestätigung.'}` : 'Es ist kein Modell eingerichtet. Nur die Beispielsitzung ist verfügbar.'}</div>
    <h2>So verbinden Sie ein Modell</h2>
    <p><b>Weg 1: Anthropic API.</b> Legen Sie im Projektordner eine Datei <code>.env</code> an und tragen Sie Ihren Schlüssel ein. Er bleibt auf dem Server, der Browser sieht ihn nie.</p>
    <pre>ANTHROPIC_API_KEY=sk-ant-…
JEDI_PROVIDER=anthropic</pre>
    <p><b>Weg 2: Claude Code.</b> Wenn auf diesem Rechner <code>claude</code> installiert und angemeldet ist, nutzt der Rat es automatisch, sofern kein API-Schlüssel gesetzt ist. Die Anfragen gehen ebenfalls an Anthropic und werden über Ihr Claude-Konto abgerechnet.</p>
    <pre>JEDI_PROVIDER=claude-cli</pre>
    <p>Danach den Server neu starten: <code>npm start</code>. Modell ändern mit <code>JEDI_MODEL</code> (Standard: <code>claude-opus-5-5</code>).</p>
    <h2>Was gesendet wird</h2>
    <p>Ihre Lagebeschreibung, Ihre Einwürfe, die Profile der Mitglieder und der bisherige Verlauf der Sitzung. Gespeichert wird alles nur lokal im Ordner <code>data/</code>.</p>
    <h2>Grenzen je Sitzung</h2>
    <p>Standard: höchstens ${STATUS.limits.maxRounds} Debattenrunden und ${fmtUsd(STATUS.limits.maxCostUsd)} Modellkosten (Listenpreis). Beides lässt sich beim Einberufen ändern. Der Vorsitz beendet die Sitzung früher, wenn eine weitere Runde die Empfehlung voraussichtlich nicht mehr verändert.</p>
  </div>`;
}

route();
