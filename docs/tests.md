# Tests

## Unit-Tests der Schrittmaschine

```
npm test
```

Läuft mit einem simulierten Anbieter, ohne Netz und ohne Kosten. Geprüft wird:

- vollständiger Ablauf bis Beschluss mit Minderheitsvotum
- kurze Sitzung: geringer Einsatz, Beschluss direkt nach den Ersteinschätzungen
- abgebrochener Aufruf: Fortsetzen ohne doppelte Beiträge
- Serverneustart mitten im Aufruf wird als unterbrochen erkannt und fortgesetzt
- Rückfrage wartet auf Antwort, danach neue Verdichtung
- „Mit Annahme arbeiten“ beendet das Warten ohne Antwort
- direkter Einwurf an ein Mitglied verwirft den Rundenplan, das Mitglied antwortet zuerst
- Beschluss auf Verlangen und Kostenlimit
- neue Information nach dem Beschluss öffnet die Beratung erneut
- Gegenprobe bei Einigkeit und mittlerem Einsatz
- geringer Einsatz: höchstens eine Runde Wortbeiträge
- angeforderte Gegenprobe kommt in den Plan, auch wenn der Vorsitz eigene Beiträge plant

## Oberflächentests

```
npm run test:e2e
```

Playwright mit Chromium gegen einen echten Server mit simuliertem Anbieter, auf
Desktop- und Telefongröße:

- ganzer Weg: Rat besetzen, eingreifen, beschließen, neu laden, Protokoll
- Abbruch während eines Beitrags: Fortsetzen ohne Doppelungen

Beide Testsuiten müssen vor jedem Abschluss grün sein.

## Abnahme mit dem echten Modell

Die Szenarien in `test/scenarios/` führt `scripts/drive.mjs` über die API eines
laufenden Servers aus. Das kostet echtes Geld (etwa 0,80 bis 2,50 USD je
Szenario).

```
npm start &
node scripts/drive.mjs test/scenarios/1-kanzlei.json --out runs/1-kanzlei
node scripts/transcript.mjs runs/1-kanzlei/session.json --anonym
```

| Szenario | Prüft |
| --- | --- |
| `1-kanzlei.json` | Kanzleientscheidung mit Munger, Bürovorsteherin, Picard und Curie, mehrere Runden, Einwürfe während der Debatte |
| `2-familie.json` | Private Entscheidung mit Munger, Seneca, Leia und Bürovorsteherin |
| `3-kurz.json` | Geringer Einsatz, kurzer Weg zum Versuch |
| `4-fiktiv.json` | Ernie, Gandalf und Darth Vader: Stimmen der Figuren |

`--anonym` ersetzt die Namen im Protokoll. So lässt sich prüfen, ob man die
Figuren an Urteil und Stimme erkennt.

Ergebnisse landen in `runs/` (nicht im Repository).
