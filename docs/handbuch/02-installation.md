# 2 — Installation und Modell

Jedi-Council ist ein kleiner Server, der auf Ihrem Rechner läuft. Sie bedienen
ihn im Browser.

## Voraussetzungen

- [Node.js](https://nodejs.org) ab Version 20.6 (empfohlen: 24)
- ein Zugang zu Claude: entweder ein lokal angemeldetes
  [Claude Code](https://claude.com/claude-code) oder ein API-Schlüssel von
  Anthropic

## Starten

Im Terminal im Projektordner:

```
npm install
npm start
```

Dann im Browser **http://127.0.0.1:4747** öffnen. Einen Build-Schritt gibt es
nicht.

## Modell verbinden

Der Server sucht beim Start selbst einen Anbieter (`JEDI_PROVIDER=auto`):

1. Ist ein **API-Schlüssel** gesetzt, nutzt er die Anthropic API.
2. Sonst nutzt er ein **lokal angemeldetes Claude Code** (`claude -p`). Die
   Kosten laufen dann über Ihr Claude-Konto.
3. Findet er keines von beiden, bleibt die Beispielsitzung zum Ansehen. Die
   Startseite zeigt dann „Noch kein Modell eingerichtet“.

Für den API-Schlüssel legen Sie im Projektordner eine Datei `.env` an:

```
ANTHROPIC_API_KEY=sk-ant-…
JEDI_PROVIDER=anthropic
```

Die Seite **Modell** in der linken Leiste zeigt, welcher Anbieter aktiv ist und
wohin Ihre Eingaben gehen. Vor der ersten Sitzung bestätigen Sie das einmal.

Alle Einstellungen stehen in [docs/konfiguration.md](../konfiguration.md).

## Vom Telefon aus

Soll das Telefon im selben WLAN zugreifen, starten Sie so:

```
HOST=0.0.0.0 JEDI_TOKEN=ein-langes-geheimnis npm start
```

Auf dem Telefon öffnen Sie einmal `http://<rechner-ip>:4747/?token=ein-langes-geheimnis`.
Der Browser merkt sich den Zugang für ein Jahr. Ohne Token verweigert der Server
den Zugriff von außen.

## Aktualisieren

Neue Fassung holen, `npm install` ausführen und den Server neu starten. Laufende
Sitzungen setzen Sie danach mit **Fortsetzen** fort. Es geht nichts verloren.
