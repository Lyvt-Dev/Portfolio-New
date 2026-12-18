# Lyvt – Portfolio

Statische Seite (HTML, CSS, ES-Module, [three.js](https://threejs.org) unter `vendor/`), kein Build-Schritt.

Lokal starten: `python3 -m http.server 8765` im Ordner, dann http://localhost:8765 öffnen.

- `js/main.js` – Szene, Einlaufen von rechts, Anlehn-Pose (`LEAN` oben, Grad wie in Blockbench), Kopf folgt der Maus
- `js/rig.js` – hängt die Würfel aus `assets/models/Lyvt_R15.bbmodel` an ein R15-Skelett und bewegt sie per Bone-Rotation
- `js/walk.js` – Walk-Animation
- `js/steps.js` – Schritt-Geräusche beim Reinlaufen (im Browser erzeugt, nur wenn der Browser Ton erlaubt)
- Fakten, Projekte und Texte stehen direkt in `index.html` (Deutsch im Text, Englisch im Attribut `data-en`)
- `js/i18n.js` – Sprachumschalter DE/EN (merkt sich die Wahl, sonst Browsersprache; `?lang=en` erzwingt Englisch)

`?still` in der URL überspringt die Animation (zum Testen der Pose).

## Lizenz

Nur eine Vorschau des Codes: Ansehen ist erlaubt, Kopieren, Verwenden oder Weiterverbreiten nicht. Details in [LICENSE](LICENSE).
