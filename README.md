# Sephral's Undo

Privates Modul (noch nicht veröffentlicht). Merkt sich, was sich in der Welt ändert, und nimmt es wieder zurück: Änderungen an Akteuren, Items und Prototypen, Schaden samt Wunden, Token Bewegungen, Löschen und Anlegen. Auch die Änderungen der Spieler.

- Öffnen: Uhrsymbol in den Token Werkzeugen oder Strg+Alt+H. Strg+Alt+Z nimmt den letzten Schritt zurück.
- Wurde ein Wert inzwischen erneut geändert, fragt das Modul, bevor es ihn überschreibt.
- Nicht aufgezeichnet bzw. nicht gezeigt: was beim Laden der Welt von selbst passiert, Musik an und aus, reine Vermerke anderer Module.
- Der Verlauf liegt im Browser der Spielleitung (IndexedDB), je Welt, die letzten 200 Schritte.

Nicht zurückholen lassen sich: überschriebene Bilddateien, Nebel, Welteinstellungen, Daten die Module außerhalb von Dokumenten speichern, und alles, was vor dem Aktivieren oder ohne verbundene Spielleitung geschah.

Prüfen: `npm test`.
