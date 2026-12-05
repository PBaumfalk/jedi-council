// Oberflächentest mit simuliertem Anbieter: Besetzen → Beratung → Einwurf →
// Beschluss → Neuladen → Protokoll. Prüft Desktop und Telefonbreite.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createApp } from '../../server.mjs';
import { tmpDir, provider } from '../helpers.mjs';

let app, base, browser;

before(async () => {
  app = createApp({ dataDir: tmpDir(), provider: provider({ decideAt: 3 }, { delayMs: 250 }) });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); app?.server.close(); });

async function waitFor(page, fn, arg, ms = 20000) {
  await page.waitForFunction(fn, arg, { timeout: ms, polling: 150 });
}

test('ganzer Weg: Rat besetzen, eingreifen, beschließen, neu laden, Protokoll', async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${base}/#/neu`);
  await page.fill('#q', 'Soll ich die Stelle offenhalten oder einen KI-Agenten die Fälle vorbereiten lassen?');
  // Anbieter muss vor dem Start bestätigt werden
  assert.equal(await page.isDisabled('#go'), true);
  assert.match(await page.textContent('#prov'), /Ihre Eingaben gehen an/);
  await page.check('#ack');
  await page.click('[data-tab="auswahl"]');
  await page.click('[data-toggle="leia"]');
  await page.waitForSelector('#go:not([disabled])');
  await page.click('#go');
  await page.waitForURL(/#\/s\//);
  const id = decodeURIComponent(page.url().split('#/s/')[1]);

  // Ersteinschätzungen werden gemeinsam aufgedeckt
  await page.waitForSelector('.pos.reveal', { timeout: 20000 });
  assert.equal(await page.locator('.pos.reveal').count(), 5);

  // Einwurf direkt an ein Mitglied, während der Rat tagt
  await page.waitForSelector('.contrib', { timeout: 20000 });
  await page.selectOption('#ct', 'picard');
  await page.fill('#cx', 'Ich habe höchstens vier Stunden pro Woche.');
  await page.press('#cx', 'Enter');
  await page.waitForSelector('.user-ev >> text=vier Stunden');
  // Picard antwortet auf den Einwurf
  await waitFor(page, () => [...document.querySelectorAll('.contrib')].some((c) => /Picard/.test(c.textContent) && /Ihren Einwurf/.test(c.textContent)));

  // Beschluss verlangen
  await page.click('[data-cmd="decide"]');
  await page.waitForSelector('.sheet', { timeout: 20000 });
  assert.ok(await page.evaluate(() => document.body.classList.contains('daylight')));
  await waitFor(page, () => document.querySelector('.sheet .minority .who'));
  assert.match(await page.textContent('.sheet .minority'), /Minderheitsvotum/);

  // Sprung aus dem Beschluss in den Verlauf
  await page.click('.sheet .src button');
  await waitFor(page, () => document.querySelector('.flash'));

  // Protokoll festhalten
  await page.fill('#j-dec', 'Pilot mit fünf Akten gestartet.');
  await page.click('[data-verdict="teilweise"]');
  await page.click('#j-save');
  await page.waitForSelector('#toast.show');

  // Neu laden: alles ist noch da
  await page.reload();
  await page.waitForSelector('.sheet');
  assert.equal(await page.inputValue('#j-dec'), 'Pilot mit fünf Akten gestartet.');
  assert.equal(await page.getAttribute('[data-verdict="teilweise"]', 'aria-pressed'), 'true');
  const turnsAfter = await page.locator('.contrib').count();
  assert.ok(turnsAfter >= 3);

  // Übersicht zeigt die Sitzung
  await page.goto(`${base}/#/`);
  await page.waitForSelector(`a[href="#/s/${id}"]`);
  assert.match(await page.textContent(`a[href="#/s/${id}"]`), /Entscheidung festgehalten/);

  // Telefonbreite: Sitzung lesbar, Eingabefeld erreichbar
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await mob.goto(`${base}/#/s/${id}`);
  await mob.waitForSelector('.sheet');
  const overflow = await mob.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(overflow <= 1, `kein horizontales Scrollen (Überlauf ${overflow}px)`);
  assert.ok(await mob.isVisible('#cx'));
  assert.deepEqual(errors, []);
});

test('Abbruch während eines Beitrags: Fortsetzen ohne Doppelungen', async () => {
  const page = await browser.newPage();
  await page.request.post(`${base}/api/ack`);
  const res = await page.request.post(`${base}/api/sessions`, { data: { question: 'Soll ich das Mandat annehmen oder das Wochenende halten?', members: ['munger', 'seneca'] } });
  const { session } = await res.json();
  await page.goto(`${base}/#/s/${session.id}`);
  await page.waitForSelector('#thinking', { timeout: 20000 });
  await waitFor(page, () => /hat das Wort/.test(document.querySelector('#speaking')?.textContent || ''));
  await page.click('[data-cmd="pause"]');
  await page.waitForSelector('#err [data-resume]', { timeout: 10000 });
  assert.match(await page.textContent('#err'), /nicht gespeichert/);
  await page.reload();
  await page.waitForSelector('#err [data-resume]');
  await page.click('#err [data-resume]');
  await page.waitForSelector('.sheet', { timeout: 30000 });
  const s = (await (await page.request.get(`${base}/api/sessions/${session.id}`)).json()).session;
  const keys = s.events.filter((e) => e.step).map((e) => e.step);
  assert.equal(new Set(keys).size, keys.length);
});
