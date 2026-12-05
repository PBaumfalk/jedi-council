# Architektur und Entscheidungen

## Überblick

```
Browser (Vanilla JS)                 Server (Node, node:http)                    data/
┌──────────────────────────┐  JSON  ┌───────────────────────────────────┐     ┌──────────────────┐
│ Saal, Einberufen,        │───────▶│ API, Token, Origin-Prüfung        │────▶│ sessions/*.json  │
│ Sitzung, Modell          │        │ Orchestrator (Schrittmaschine)    │     │ members.json     │
│ SVG-Halbkreis, Fäden     │◀───────│ Prompts, Personas, Stimmen        │     │ councils.json    │
└──────────────────────────┘  SSE   │ Provider: API │ claude -p │ Test  │     │ settings.json    │
                                    └────────────────┬──────────────────┘     └──────────────────┘
                                                     ▼
                                          Anthropic (claude-opus-5-5)
```

Ein Prozess, keine Datenbank, keine Build-Kette.

## Verzeichnisse

```
server.mjs              HTTP, API, SSE, statische Dateien, Token
lib/orchestrator.mjs    Schrittmaschine der Sitzung
lib/prompts.mjs         Rollen, Hausregeln, Antwortschemata
lib/providers.mjs       Anthropic API, Claude Code CLI, Testanbieter, Preise
lib/personas.mjs        Urteilsprofile der 33 Figuren, Vorsitz, normalizeMember
lib/voices.mjs          Stimmen der Figuren: sound, world, sample, never
lib/store.mjs           Dateiablage, atomare Schreibvorgänge
public/                 Oberfläche (index.html, app.js, app.css, icon.svg)
public/portraits/       Porträts, Saal (chamber.jpg), Siegel (seal.jpg)
examples/               Aufgezeichnete Beispielsitzung
scripts/drive.mjs       Abnahmefahrer: führt ein Szenario über die API
scripts/transcript.mjs  Protokollexport als Markdown, optional anonym
test/unit/              Schrittmaschine mit Testanbieter
test/e2e/               Oberfläche mit Playwright
test/scenarios/         Szenarien für Live-Abnahmen
```

## Ablauf einer Sitzung

Die Schrittmaschine kennt sechs Schrittarten:

| Schritt | Schlüssel | Aufgabe |
| --- | --- | --- |
| frame | `frame:<n>` | Verdichtung, Einsatz, Rückfrage |
| positions | `pos:<id>` | Unabhängige Ersteinschätzungen, parallel |
| moderate | `mod:<runde>:<nr>` | Vorsitz plant die Runde, Streitpunkte, Register |
| turn | `turn:<plan>:<platz>` | Wortbeitrag eines Mitglieds |
| decision | `decision:<n>` | Beschluss |
| minority | `minority:<n>` | Minderheitsvotum |

Jeder Modellaufruf hat einen festen Schrittschlüssel. Ein Ergebnis wird erst
nach erfolgreichem Aufruf als Ereignis gespeichert. Abbruch, Netzfehler oder
Neustart verlieren nur den laufenden Schritt. **Diese Invariante darf nicht
brechen:** Sie verhindert doppelte Beiträge nach einem Abbruch.

## Entscheidungen

| Thema | Entscheidung | Begründung |
| --- | --- | --- |
| Server | `node:http` ohne Framework | Wenige Routen, keine Abhängigkeit, die veraltet |
| Oberfläche | Vanilla JS mit Hash-Router, kein Build | Ein Werkzeug für eine Person, sofort lauffähig nach `npm install` |
| Echtzeit | Server-Sent Events | Nur der Server schiebt Ereignisse. Neuladen holt den Stand ohne Modellaufruf |
| Ablage | JSON-Dateien, atomar geschrieben | Eine Sitzung ist ein Dokument. Sichern heißt Ordner kopieren |
| Modell | `claude-opus-5-5`, strukturierte Antworten nach Schema | Jede Rolle liefert Felder, die die Oberfläche direkt darstellt |
| Anbieter | API oder lokales `claude -p` | Ohne API-Schlüssel nutzbar, abgerechnet über das Claude-Konto |
| Unabhängigkeit | Ersteinschätzungen parallel und blind | Verhindert, dass die erste Meinung alle anderen färbt |
| Personas | Urteilsprofil plus Stimme | Das Profil sagt, was eine Figur bemerkt. Die Stimme sagt, wie sie es sagt. Ohne Stimme klangen alle wie dieselbe Beratung |
| Zitate | Ausgeschlossen, Stimmproben frei formuliert | Keine falschen Zitate realer Personen, keine Werkzitate |
| Porträts | Gesichtslose Silhouetten, erzeugt mit Higgsfield | Keine Nachbildung realer Gesichter oder geschützter Designs |
| Design | Eigener Ratssaal-Look, kein Baumfalk-UI | Ausdrücklicher Wunsch, eigene Handschrift |

## Prompt-Aufbau

`memberSystem` in `lib/prompts.mjs` setzt sich zusammen aus Hausregeln
(Deutsch, Siezen, Annahmen markieren, keine Zitate realer Personen, Kennungen
nie im Sprechtext), dem gerenderten Profil (`renderMember`: Leitfrage, Bemerkt
früh, Überzeugt durch, Unterschätzt, Ändert Meinung, Ton, Sprechweise, Welt,
Stimmprobe, Würde nie) und den Regeln zu Stimme, Konkretheit und Länge, getrennt
nach realen Personen, fiktiven Figuren und Rollen.

Neue Mitglieder aus `personaPrompt` und `castPrompt` bekommen dieselben
Stimmfelder. Bestehende Sitzungen behalten die Profile, mit denen sie begonnen
haben.
