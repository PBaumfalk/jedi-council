# Konfiguration

Alle Einstellungen sind Umgebungsvariablen. `npm start` liest zusätzlich die
Datei `.env` im Projektordner, falls vorhanden.

| Variable | Standard | Bedeutung |
| --- | --- | --- |
| `JEDI_PROVIDER` | `auto` | `auto`, `anthropic`, `claude-cli` oder `none` |
| `ANTHROPIC_API_KEY` | – | Schlüssel für die Anthropic API. Gehört in `.env`, nie in den Browser |
| `ANTHROPIC_AUTH_TOKEN` | – | Alternative zum Schlüssel, z. B. aus `ant auth login` |
| `JEDI_MODEL` | `claude-opus-5-5` | Modell für alle Rollen |
| `JEDI_CLAUDE_BIN` | `claude` | Pfad zu Claude Code für den CLI-Anbieter |
| `PORT` | `4747` | Port |
| `HOST` | `127.0.0.1` | Adresse. Alles außer lokal verlangt `JEDI_TOKEN` |
| `JEDI_TOKEN` | – | Zugangstoken. Aufruf einmal mit `/?token=…`, danach Cookie für ein Jahr |
| `JEDI_DATA_DIR` | `data/` | Ablage von Sitzungen, eigenen Mitgliedern, Beiräten und Einstellungen |

## Anbieterwahl bei `auto`

1. Schlüssel oder Token gesetzt: Anthropic API
2. `claude` gefunden: lokal angemeldetes Claude Code (`claude -p`)
3. sonst kein Anbieter, nur die Beispielsitzung

## Grenzen je Sitzung

Standard 4 Runden und 3 USD (`DEFAULT_LIMITS` in `lib/orchestrator.mjs`).
Beim Einberufen änderbar: 1 bis 8 Runden, 0,20 bis 20 USD. Die Kosten rechnet
`lib/providers.mjs` nach Listenpreis aus der Token-Nutzung.

## Beispiel `.env`

```
ANTHROPIC_API_KEY=sk-ant-…
JEDI_PROVIDER=anthropic
```

`.env` steht in `.gitignore`.
