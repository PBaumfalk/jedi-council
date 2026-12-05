# Jedi-Council – Projektregeln

- Designsystem: **kein Baumfalk-UI.** Patrick wollte ausdrücklich einen eigenen Ratssaal-Look („eigene Handschrift“, Auftrag vom 05.12.2026). Nicht erneut fragen.
- Produktsprache Deutsch, Nutzer wird gesiezt.
- Stack: Node ≥ 20.6 ohne Framework, Oberfläche ohne Build in `public/`. Modell: `claude-opus-5-5` über Anthropic SDK oder lokales `claude -p`.
- Orchestrierung ist eine Schrittmaschine (`lib/orchestrator.mjs`). Jeder Modellaufruf hat einen festen Schrittschlüssel; Ergebnisse werden erst nach Erfolg gespeichert. Diese Invariante nicht brechen (keine Doppelbeiträge nach Abbruch).
- Vor Abschluss: `npm test` und `npm run test:e2e` grün.
- `.env` enthält ggf. den API-Schlüssel: nicht lesen, nicht ausgeben.
