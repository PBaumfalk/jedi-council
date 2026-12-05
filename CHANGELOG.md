# Änderungsprotokoll

Alle nennenswerten Änderungen an Jedi-Council. Versionen folgen
[Semantic Versioning](https://semver.org/lang/de/).

## [1.0.0] – 2026-12-05

Erste Fassung.

### Beratung
- Schrittmaschine mit festen Schrittschlüsseln: Verdichtung, Rückfrage,
  unabhängige Ersteinschätzungen, moderierte Runden, Beschluss, Minderheitsvotum
- Einsatz gering, mittel oder hoch bestimmt die Länge der Debatte; Gegenprobe
  bei vorschneller Einigkeit
- Streitpunkte und Vorschlagsregister (aktiv, verworfen, zurückgezogen)
- Einwürfe als Nachtrag, Korrektur, vertrauliche Randbedingung oder Frage, an
  den Rat oder ein Mitglied; Befehle Beschluss jetzt, Vertiefen, Anhalten,
  Fortsetzen
- Neue Information nach dem Beschluss öffnet die Beratung erneut
- Protokoll mit Entscheidung, Ergebnis und Wertung
- Runden- und Kostenlimit je Sitzung

### Figuren
- 33 kuratierte Figuren: historisch, aktuell, Unternehmer, fiktiv, Rolle
- Urteilsprofil je Figur und Stimme mit Sprechweise, Welt, frei formulierter
  Stimmprobe und Tabus (`lib/voices.mjs`)
- Besetzungsvorschlag durch den Vorsitz, gespeicherte Beiräte, eigene Mitglieder
  mit vom Modell entworfenem Profil
- Suche und Filter in der Auswahl

### Oberfläche
- Eigener Ratssaal-Look, hell und dunkel, Desktop und Telefon
- Gesichtslose Porträts, Saal und Siegel, erzeugt mit Higgsfield
- Antwortfäden im Halbkreis, Antwortkarten und Rückverweise je Beitrag,
  Hervorhebung beim Überfahren
- Vibration bei neuen Beiträgen und beim Beschluss (Android)

### Betrieb
- Anbieter Anthropic API oder lokales Claude Code, automatische Wahl
- Zugriff im WLAN nur mit Token; Origin-Prüfung für schreibende Anfragen
- Handbuch in zwölf Kapiteln, Architektur-, Konfigurations- und Testdokumentation
