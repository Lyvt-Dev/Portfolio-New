// Sprache umschalten: Deutsch steht im HTML, Englisch in data-en an jedem Element.
const META = {
  de: {
    title: 'Lyvt – Developer & 3D-Modeler',
    description: 'Portfolio von Lyvt: Developer und 3D-Modeler. Minecraft-Plugins, Launcher, Rust-Engines, Blockbench-Modelle, Apps und Spiele.',
    stage: '3D-Modell von Lyvt, der von rechts ins Bild läuft und sich an den linken Rand lehnt',
  },
  en: {
    title: 'Lyvt – Developer & 3D Modeler',
    description: 'Portfolio of Lyvt: developer and 3D modeler. Minecraft plugins, launchers, Rust engines, Blockbench models, apps and games.',
    stage: '3D model of Lyvt walking in from the right and leaning against the left edge',
  },
};

// Unterseiten (z. B. das Easteregg) bringen eigenen Titel/Beschreibung mit
const PAGE = document.documentElement.dataset.page;
if (PAGE === 'egg') {
  META.de = { title: 'Lyvt – Easteregg', description: 'Du hast das Easteregg gefunden.', stage: '3D-Modell von Lyvt, der über sich erzählt und dabei gestikuliert' };
  META.en = { title: 'Lyvt – Easter egg', description: 'You found the easter egg.', stage: '3D model of Lyvt talking about himself and gesturing' };
}

const els = [...document.querySelectorAll('[data-en]')];
for (const el of els) el.dataset.de = el.textContent;
const buttons = [...document.querySelectorAll('.lang button')];

export function setLang(lang) {
  if (!META[lang]) lang = 'de';
  for (const el of els) el.textContent = el.dataset[lang];
  document.documentElement.lang = lang;
  document.title = META[lang].title;
  document.querySelector('meta[name="description"]').content = META[lang].description;
  document.querySelector('#stage')?.setAttribute('aria-label', META[lang].stage);
  for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.lang === lang));
  // Sprachwahl nur merken, wenn der Cookie-Hinweis nicht abgelehnt wurde
  document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
  try { if (localStorage.getItem('consent') !== 'no') localStorage.setItem('lang', lang); } catch {}
}

let saved = null;
try { saved = localStorage.getItem('lang'); } catch {}
const param = new URLSearchParams(location.search).get('lang');
setLang(param || saved || ((navigator.language || '').toLowerCase().startsWith('de') ? 'de' : 'en'));
for (const b of buttons) b.addEventListener('click', () => setLang(b.dataset.lang));
