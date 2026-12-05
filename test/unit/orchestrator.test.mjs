import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../lib/store.mjs';
import { Orchestrator, createSession } from '../../lib/orchestrator.mjs';
import { normalizeMember, byId } from '../../lib/personas.mjs';
import { tmpDir, provider, MEMBERS } from '../helpers.mjs';

function setup(opts = {}, providerOpts = {}, limits) {
  const store = createStore(tmpDir());
  const p = provider(opts, providerOpts);
  const orch = new Orchestrator({ store, provider: p });
  const members = MEMBERS.map((id, i) => normalizeMember(byId(id), i));
  const s = createSession({ id: store.newId(), question: 'Soll ich die Stelle offenhalten oder einen KI-Agenten nutzen?', members, limits, provider: p });
  store.saveSession(s);
  return { store, orch, p, id: s.id };
}

const stepKeys = (s) => s.events.filter((e) => e.step).map((e) => e.step);
const noDupes = (s) => assert.equal(new Set(stepKeys(s)).size, stepKeys(s).length, `doppelte Schritte: ${stepKeys(s)}`);

test('vollständiger Ablauf bis Beschluss mit Minderheitsvotum', async () => {
  const { store, orch, id, p } = setup({ decideAt: 2 });
  await orch.run(id);
  const s = store.getSession(id);
  assert.equal(s.status, 'beschlossen');
  assert.equal(s.events.filter((e) => e.type === 'position').length, 3);
  assert.equal(s.events.filter((e) => e.type === 'turn').length, 2);
  assert.ok(s.decision.recommendation);
  assert.equal(s.decision.minority.member, 'vorsteherin');
  assert.deepEqual(s.decision.decisive.sources.includes('E999'), false, 'erfundene Kennungen werden entfernt');
  assert.ok(s.usage.calls >= 8);
  assert.equal(p.calls.filter((t) => t === 'position').length, 3);
  noDupes(s);
});

test('kurze Sitzung: geringer Einsatz, Vorsitz beschließt direkt nach den Ersteinschätzungen', async () => {
  const { store, orch, id } = setup({ decideAt: 1, minority: false, stakes: 'gering' });
  await orch.run(id);
  const s = store.getSession(id);
  assert.equal(s.status, 'beschlossen');
  assert.equal(s.events.filter((e) => e.type === 'turn').length, 0);
  assert.equal(s.decision.minority, null);
});

test('abgebrochener Aufruf: Fortsetzen ohne doppelte Beiträge', async () => {
  const { store, orch, id, p } = setup({ decideAt: 3 }, { delayMs: 30 });
  const running = orch.run(id);
  // warten bis der erste Wortbeitrag läuft, dann abbrechen
  for (let i = 0; i < 200; i++) {
    await new Promise((r) => setTimeout(r, 10));
    const s = store.getSession(id);
    if (s.run?.step?.startsWith('turn')) break;
  }
  orch.command(store.getSession(id), 'pause');
  await running;
  let s = store.getSession(id);
  assert.equal(s.status, 'angehalten');
  assert.match(s.error.message, /nicht gespeichert/);
  const turnsBefore = s.events.filter((e) => e.type === 'turn').length;
  await orch.run(id);
  s = store.getSession(id);
  assert.equal(s.status, 'beschlossen');
  noDupes(s);
  assert.ok(s.events.filter((e) => e.type === 'turn').length >= turnsBefore);
  assert.ok(p.calls.length > 0);
});

test('Serverneustart mitten im Aufruf wird als unterbrochen erkannt und fortgesetzt', async () => {
  const { store, id } = setup({ decideAt: 1 });
  const s = store.getSession(id);
  s.run = { step: 'frame:1', startedAt: new Date().toISOString() };
  store.saveSession(s);
  const orch2 = new Orchestrator({ store, provider: provider({ decideAt: 1, minority: false }) });
  orch2.recoverInterrupted();
  assert.equal(store.getSession(id).status, 'unterbrochen');
  await orch2.run(id);
  const done = store.getSession(id);
  assert.equal(done.status, 'beschlossen');
  noDupes(done);
});

test('Rückfrage wartet auf Antwort, danach neue Verdichtung', async () => {
  const { store, orch, id } = setup({ ask: true, decideAt: 1, minority: false });
  await orch.run(id);
  let s = store.getSession(id);
  assert.equal(s.status, 'wartet');
  assert.equal(s.events.filter((e) => e.type === 'question').length, 1);
  orch.userInput(s, { text: 'Vier Stunden pro Woche.', kind: 'antwort' });
  await orch.run(id);
  s = store.getSession(id);
  assert.equal(s.status, 'beschlossen');
  assert.equal(s.events.filter((e) => e.type === 'frame').length, 2);
});

test('„Mit Annahme arbeiten“ beendet das Warten ohne Antwort', async () => {
  const { store, orch, id } = setup({ ask: true, decideAt: 1, minority: false });
  await orch.run(id);
  orch.command(store.getSession(id), 'assume');
  await orch.run(id);
  assert.equal(store.getSession(id).status, 'beschlossen');
});

test('direkter Einwurf an ein Mitglied verwirft den Rundenplan; das Mitglied antwortet zuerst', async () => {
  const { store, orch, id } = setup({ decideAt: 4 }, { delayMs: 20 });
  const running = orch.run(id);
  let injected = null;
  for (let i = 0; i < 400; i++) {
    await new Promise((r) => setTimeout(r, 5));
    const s = store.getSession(id);
    if (s.plan && s.plan.turns.some((t) => !t.done) && s.run?.step?.startsWith('turn')) {
      injected = orch.userInput(s, { text: 'Ich habe höchstens vier Stunden pro Woche.', to: 'picard', kind: 'fakt' });
      break;
    }
  }
  assert.ok(injected, 'Einwurf gesetzt');
  await running;
  const s = store.getSession(id);
  const chairAfter = s.events.find((e) => e.type === 'chair' && Number(e.id.slice(1)) > Number(injected.id.slice(1)));
  assert.ok(chairAfter, 'Vorsitz plant nach dem Einwurf neu');
  assert.ok(chairAfter.data.handled.includes(injected.id));
  const firstTurnAfter = s.events.find((e) => e.type === 'turn' && Number(e.id.slice(1)) > Number(chairAfter.id.slice(1)));
  assert.equal(firstTurnAfter.member, 'picard');
  assert.equal(firstTurnAfter.data.responds_to, injected.id);
  noDupes(s);
});

test('Beschluss auf Verlangen und Kostenlimit', async () => {
  const a = setup({ decideAt: 9 }, {}, { maxCostUsd: 0.05 });
  await a.orch.run(a.id);
  const s1 = a.store.getSession(a.id);
  assert.equal(s1.status, 'beschlossen');
  assert.match(s1.decision.reason, /Kostenlimit/);

  const b = setup({ decideAt: 9 }, {}, { maxRounds: 1 });
  await b.orch.run(b.id);
  const s2 = b.store.getSession(b.id);
  assert.match(s2.decision.reason, /Rundenlimit/);
  assert.equal(s2.round, 1);
});

test('neue Information nach dem Beschluss öffnet die Beratung erneut', async () => {
  const { store, orch, id } = setup({ decideAt: 1, minority: false });
  await orch.run(id);
  orch.userInput(store.getSession(id), { text: 'Korrektur: Es sind 30 Fälle im Monat.', kind: 'korrektur' });
  let s = store.getSession(id);
  assert.equal(s.decision, null);
  assert.equal(s.decisions.length, 1);
  await orch.run(id);
  s = store.getSession(id);
  assert.equal(s.status, 'beschlossen');
  assert.equal(s.events.filter((e) => e.type === 'decision').length, 2);
  noDupes(s);
});

test('Gegenprobe: Einigkeit bei mittlerem Einsatz wird einmal geprüft, dann beschlossen', async () => {
  const { store, orch, id } = setup({ decideAt: 1, minority: false });
  await orch.run(id);
  const s = store.getSession(id);
  const turns = s.events.filter((e) => e.type === 'turn');
  assert.equal(turns.length, 1);
  assert.equal(turns[0].data.move, 'gegenprobe');
  assert.equal(s.status, 'beschlossen');
  noDupes(s);
});

test('geringer Einsatz: höchstens eine Runde Wortbeiträge', async () => {
  const { store, orch, id } = setup({ stakes: 'gering', minority: false });
  await orch.run(id);
  const s = store.getSession(id);
  assert.equal(s.status, 'beschlossen');
  assert.equal(s.events.filter((e) => e.type === 'chair').length, 2);
  assert.equal(s.events.filter((e) => e.type === 'turn').length, 2);
});

test('angeforderte Gegenprobe kommt in den Plan, auch wenn der Vorsitz eigene Beiträge plant', async () => {
  const { store, orch, id } = setup({ decideAt: 2, minority: false, steelman: 'picard' });
  await orch.run(id);
  const s = store.getSession(id);
  const firstChair = s.events.find((e) => e.type === 'chair');
  assert.equal(firstChair.data.steelman, 'picard');
  const firstTurn = s.events.find((e) => e.type === 'turn');
  assert.equal(firstTurn.member, 'picard');
  assert.equal(firstTurn.data.move, 'gegenprobe');
  assert.equal(s.events.filter((e) => e.data?.move === 'gegenprobe').length, 1, 'nur einmal');
  noDupes(s);
});
