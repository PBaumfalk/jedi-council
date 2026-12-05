# 11 — Datenschutz

## Was an das Modell geht

Beide Anbieter senden an Anthropic, PBC:

- Ihre Lage und alle Einwürfe, auch vertrauliche,
- die Profile der Mitglieder, auch eigene,
- den bisherigen Verlauf der Sitzung.

Vor der ersten Sitzung zeigt die Oberfläche den Empfänger und verlangt eine
Bestätigung. Die Seite **Modell** zeigt ihn jederzeit.

> **Hinweis für Kanzleien:** Schildern Sie Mandatsfälle so, dass keine
> Mandanten erkennbar sind. Namen, Aktenzeichen und Gesundheitsdaten gehören
> nicht in die Lage. Ob Ihr Vertrag mit Anthropic eine Verarbeitung von
> Mandantendaten erlaubt, klären Sie vorher.

## Was gespeichert wird

Nur auf Ihrem Rechner, im Ordner `data/`:

| Datei | Inhalt |
| --- | --- |
| `sessions/<id>.json` | Jede Sitzung mit Verlauf, Beschluss und Protokoll |
| `members.json` | Ihre eigenen Mitglieder |
| `councils.json` | Ihre gespeicherten Beiräte |
| `settings.json` | Ihre Bestätigung des Empfängers |

Die Oberfläche hat noch keinen Knopf zum Löschen einer Sitzung. Löschen Sie
dazu die Datei in `data/sessions/`. Der API-Schlüssel steht nur in `.env`
und erreicht den Browser nie.

## Vertrauliche Einwürfe

Ein Einwurf der Art **Vertraulich** fließt in die Beratung ein. Der Rat darf ihn
berücksichtigen, zitiert ihn im Beschluss aber nicht wörtlich. Er geht trotzdem
an das Modell und steht in der Sitzungsdatei.

## Zugriff von außen

Standardmäßig hört der Server nur auf `127.0.0.1`. Andere Geräte erreichen ihn
nur, wenn Sie `HOST` ändern. Dann ist `JEDI_TOKEN` Pflicht. Anfragen von fremden
Websites weist der Server ab.
