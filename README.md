# Lyvt – Portfolio

Statische Seite (HTML, CSS, ES-Module, [three.js](https://threejs.org) unter `vendor/`), kein Build-Schritt.

Lokal starten: `python3 -m http.server 8765` im Ordner, dann http://localhost:8765 öffnen.

- `js/main.js` – Szene, Einlaufen von rechts, Anlehn-Pose (`LEAN` oben, Grad wie in Blockbench), Kopf folgt der Maus
- `js/rig.js` – hängt die Würfel aus `assets/models/Lyvt_R15.bbmodel` an ein R15-Skelett und bewegt sie per Bone-Rotation
- `js/walk.js` – Walk-Animation
- `js/steps.js` – Schritt-Geräusche und Sprech-Blips (im Browser erzeugt; Ton erst nach Klick auf „Ton an“)
- `js/lofi.js` – Lofi-Loop (im Browser erzeugt), startet erst wenn er lehnt und Ton an ist, blendet langsam ein; Schalter „Musik“ in der Nav
- `js/laptop.js` + `assets/models/laptop.bbmodel` – Laptop: unter dem Arm beim Reinlaufen, nach dem Anlehnen rausholen und tippen; dabei wird der Text rechts „gecodet“ (Quelltext tippt sich, dann erscheint das fertige Element)
- `easteregg/` + `js/egg.js` – Easteregg (Klick auf „© 2026 Lyvt“ im Footer): Lyvt erzählt über sich und gestikuliert, Text + Gesten in `LINES`/`GESTURES`
- Fakten, Projekte und Texte stehen direkt in `index.html` (Deutsch im Text, Englisch im Attribut `data-en`)
- `js/i18n.js` – Sprachumschalter DE/EN (merkt sich die Wahl, sonst Browsersprache; `?lang=en` erzwingt Englisch)

`?still` in der URL überspringt die Animation (zum Testen der Pose).

## Lizenz

Nur eine Vorschau des Codes: Ansehen ist erlaubt, Kopieren, Verwenden oder Weiterverbreiten nicht. Details in [LICENSE](LICENSE).
