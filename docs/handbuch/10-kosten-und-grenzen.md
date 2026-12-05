# 10 — Kosten und Grenzen

## Was eine Sitzung kostet

Jede Sitzung braucht etwa 10 bis 20 Modellaufrufe. Mit Claude Opus 5.5 kosten
typische Sitzungen nach Listenpreis zwischen 0,80 und 2,50 USD:

| Sitzung | Runden | Kosten |
| --- | --- | --- |
| Kleine Frage, geringer Einsatz | 0–1 | etwa 0,80 $ |
| Familienentscheidung, drei Mitglieder | 1–2 | etwa 1,20 $ |
| Kanzleientscheidung, fünf Mitglieder | 3 | etwa 2,00 $ |
| Drei fiktive Figuren mit langer Debatte | 4 | etwa 2,30 $ |

Mit dem Anbieter **Claude Code** zeigt die Oberfläche denselben Listenpreis. Die
Abrechnung läuft dann über Ihr Claude-Konto.

## Grenzen je Sitzung

Beim Einberufen legen Sie fest:

- **Höchstens Runden:** Standard 4, möglich 1 bis 8
- **Kostenlimit in USD:** Standard 3, möglich 0,20 bis 20

Ab 85 Prozent des Kostenlimits beschließt der Vorsitz. „Vertiefen“ hebt das
Rundenlimit um bis zu zwei Runden an.

## Wie lange der Rat streitet

Die Länge richtet sich nach dem **Einsatz**:

- **Gering** (billig, umkehrbar): höchstens eine Runde Wortbeiträge, dann ein
  Beschluss mit kleinem Versuch. Streit über den Versuchsaufbau ist kein Grund
  für eine weitere Runde.
- **Mittel oder hoch:** Einigkeit ohne Debatte wird nicht einfach beschlossen.
  Erst macht ein Mitglied die Gegenprobe.

## Abbruch und Fortsetzen

Jeder Modellaufruf ist ein eigener Schritt. Gespeichert wird erst, wenn er
erfolgreich war. Ein Netzfehler, ein Klick auf **Anhalten** oder ein
Serverneustart verliert nur den laufenden Schritt. **Fortsetzen** wiederholt
genau diesen, ohne doppelte Beiträge. Neuladen der Seite kostet nichts.
