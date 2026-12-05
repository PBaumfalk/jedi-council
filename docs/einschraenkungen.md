# Bekannte Einschränkungen

- **Ein Nutzer.** Es gibt keine Konten. Wer den Server erreicht, sieht alle
  Sitzungen. Für mehrere Personen braucht es getrennte Instanzen mit eigenem
  `JEDI_DATA_DIR`.
- **Sitzungen löschen** geht nur über die Datei in `data/sessions/`. Die API
  kennt `DELETE /api/sessions/<id>`, die Oberfläche hat dafür noch keinen Knopf.
- **Siezen für alle.** Auch fiktive Figuren wie Ernie oder Pippi siezen. Ein
  Duzen ist nicht vorgesehen.
- **Alte Sitzungen** behalten die Profile vom Zeitpunkt ihres Starts. Neue
  Stimmen wirken erst in neuen Sitzungen.
- **Stimmen kosten Länge.** Seit den Stimmprofilen sind Beiträge länger. Eine
  Sitzung mit drei Figuren kostete im Vergleich 2,27 statt 1,22 USD, bei vier
  statt zwei Runden.
- **Figurentreue ist nicht garantiert.** Das Modell trifft die Stimme meist,
  aber nicht immer. Fakten zu realen Personen stammen aus dem Modellwissen und
  sind nicht einzeln geprüft.
- **Vibration** funktioniert nur auf Android. Safari unterstützt
  `navigator.vibrate` nicht.
- **Ohne Internet kein Rat.** Das Modell läuft bei Anthropic.
- **Kosten sind Schätzungen** nach Listenpreis. Beim Anbieter Claude Code
  rechnet Anthropic über das Claude-Konto ab.
