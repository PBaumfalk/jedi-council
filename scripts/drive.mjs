// Spielt eine Beratung über die normale Oberfläche durch (Playwright).
// Aufruf: node scripts/drive.mjs <szenario.json> [--base http://127.0.0.1:4747] [--out dir]
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { toMarkdown } from './transcript.mjs';

const args = process.argv.slice(2);
const scenario = JSON.parse(fs.readFileSync(args[0], 'utf8'));
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://127.0.0.1:4747';
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : path.join('runs', scenario.name);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), `[${scenario.name}]`, ...a);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('pageerror', (e) => log('SEITENFEHLER', e.message));

await page.goto(`${base}/#/neu`);
await page.waitForSelector('#q');
await page.fill('#q', scenario.question);
await page.click('[data-tab="auswahl"]');
const selected = await page.$$eval('[data-toggle][aria-pressed="true"]', (els) => els.map((e) => e.dataset.toggle));
for (const id of selected) if (!scenario.members.includes(id)) await page.click(`[data-toggle="${id}"]`);
for (const id of scenario.members) if (!selected.includes(id)) await page.click(`[data-toggle="${id}"]`);
const ack = await page.$('#ack:not([disabled])');
if (ack) await ack.check();
await page.screenshot({ path: path.join(out, '01-besetzen.png'), fullPage: false });
await page.waitForSelector('#go:not([disabled])');
await page.click('#go');
await page.waitForURL(/#\/s\//);
const id = decodeURIComponent(page.url().split('#/s/')[1]);
log('Sitzung', id);

const get = () => page.evaluate(async (sid) => (await (await fetch(`/api/sessions/${sid}`)).json()).session, id);
const injections = [...(scenario.injections || [])];
let shotDebate = false;
const t0 = Date.now();
let s;
while (Date.now() - t0 < (scenario.timeoutMin || 30) * 60000) {
  await page.waitForTimeout(3000);
  s = await get();
  const turns = s.events.filter((e) => e.type === 'turn').length;
  if (s.status === 'wartet') {
    if (scenario.answer) {
      log('Rückfrage – antworte');
      await page.fill('#cx', scenario.answer);
      await page.press('#cx', 'Enter');
    } else {
      log('Rückfrage – mit Annahme arbeiten');
      await page.click('[data-cmd="assume"]');
    }
    await page.waitForTimeout(2000);
    continue;
  }
  if (!shotDebate && turns >= 1 && s.running) {
    await page.screenshot({ path: path.join(out, '02-debatte.png') });
    shotDebate = true;
  }
  if (injections.length && turns >= injections[0].afterTurns && s.running && !s.decision) {
    const inj = injections.shift();
    log('Einwurf:', inj.text);
    if (inj.kind) await page.click(`[data-kind="${inj.kind}"]`);
    if (inj.to) await page.selectOption('#ct', inj.to);
    await page.fill('#cx', inj.text);
    await page.press('#cx', 'Enter');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(out, '03-einwurf.png') });
    continue;
  }
  if (s.error && !s.running) {
    log('FEHLER:', s.error.message, '– setze fort');
    await page.click('[data-resume]').catch(() => page.click('[data-cmd="resume"]'));
    continue;
  }
  if (s.status === 'beschlossen' && !s.running) break;
  log(`Status ${s.status}, Runde ${s.round}, ${turns} Beiträge, ${s.usage.costUsd.toFixed(2)} $${s.run ? `, läuft: ${s.run.step}` : ''}`);
}
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(out, '04-beschluss.png') });
await page.screenshot({ path: path.join(out, '05-beschluss-ganz.png'), fullPage: true });

// Sprung vom Beschluss in das Gespräch
const jump = await page.$('.sheet .src button');
if (jump) { await jump.click(); await page.waitForTimeout(1200); await page.screenshot({ path: path.join(out, '06-sprung.png') }); }

// Mobil
const mob = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await mob.goto(`${base}/#/s/${id}`);
await mob.waitForTimeout(2000);
await mob.screenshot({ path: path.join(out, '07-mobil-beschluss.png') });
await mob.evaluate(() => document.querySelector('.contrib')?.scrollIntoView({ block: 'center' }));
await mob.waitForTimeout(600);
await mob.screenshot({ path: path.join(out, '08-mobil-debatte.png') });

s = await get();
fs.writeFileSync(path.join(out, 'session.json'), JSON.stringify(s, null, 2));
fs.writeFileSync(path.join(out, 'protokoll.md'), toMarkdown(s));
fs.writeFileSync(path.join(out, 'protokoll-anonym.md'), toMarkdown(s, { anonymous: true }));
log(`Fertig: ${s.status}, ${s.round} Runden, ${s.events.filter((e) => e.type === 'turn').length} Beiträge, ${s.usage.calls} Aufrufe, ${s.usage.costUsd.toFixed(2)} $, ${Math.round((Date.now() - t0) / 1000)} s`);
await browser.close();
