// Panels, buttons and text on top of the picture.
import { NOTES, CREDITS } from './story.js';

const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const layers = ['splash', 'warning', 'menu', 'talk', 'panel', 'note', 'card'];

export const ui = {
  show(name, content) {
    const box = $(name);
    if (content) box.replaceChildren(...[content].flat());
    box.hidden = false;
    box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
    return box;
  },
  hide(...names) { for (const n of names.length ? names : layers) $(n).hidden = true; },
  isOpen: name => !$(name).hidden,

  card(text, small = false) { this.show('card', el('p', { textContent: text, className: small ? 'small' : '' })); },

  menu(items) {
    const nav = el('nav', { ariaLabel: 'Main menu' });
    for (const [label, action, off] of items) nav.append(el('button', { textContent: label, disabled: !!off, onclick: action }));
    this.show('menu', [el('h1', {}, el('img', { src: 'assets/img/title.webp', alt: 'The Haunted House' })), nav]);
    nav.querySelector('button:not(:disabled)').focus({ preventScroll: true });
  },

  panel(title, body, buttons) {
    const row = el('div', { className: 'row' }, ...buttons.map(([label, action]) => el('button', { textContent: label, onclick: action })));
    const box = el('section', { role: 'dialog', ariaLabel: title }, el('h2', { textContent: title }), ...body, row);
    box.setAttribute('aria-modal', 'true');
    this.show('panel', box);
    row.querySelector('button')?.focus({ preventScroll: true });
  },

  note(id, onClose) {
    const n = NOTES[id];
    const img = (name, alt) => el('img', { src: `assets/img/${name}.webp`, alt: alt ?? '' });
    let sheet;
    if (n.text) {
      sheet = el('article', { className: `sheet ${n.kind}` });
      if (n.date) sheet.append(el('h2', { textContent: n.date }));
      sheet.append(...n.text.map(t => el('p', { textContent: t })));
    } else if (n.kind === 'diary') {
      sheet = el('div', { className: 'diary', role: 'img', ariaLabel: n.alt }, img('diary'), img('sigil1'), img('sigil2'), img('sigil3'));
    } else sheet = el('figure', { className: n.kind }, img(n.image, n.alt), ...(n.caption ? [el('figcaption', { textContent: n.caption })] : []));
    const back = el('button', { className: 'back', textContent: 'Put it down', onclick: onClose });
    this.show('note', [sheet, back]);
    back.focus({ preventScroll: true });
  },

  // Invisible buttons over the picture: they give touch, mouse and keyboard the same targets.
  spots(list, onPick, onFocus) {
    $('spots').replaceChildren(...list.map(h => {
      const b = el('button', { ariaLabel: h.label, onclick: e => onPick(h, e), onfocus: () => onFocus(h) });
      b.dataset.id = h.id;
      b.style.cssText = `left:${(h.x - h.w / 2) / 12.8}%;top:${(h.y - h.h / 2) / 7.2}%;width:${h.w / 12.8}%;height:${h.h / 7.2}%`;
      return b;
    }));
  },

  exit(label, action) { const b = $('exit'); b.hidden = !label; if (label) { b.textContent = `${label} →`; b.onclick = action; } },
  hint(text = '') { $('hint').textContent = text; },
  tools(on) { $('pause').hidden = !on; },
  cursor(kind) { $('stage').dataset.cursor = kind; },

  slider(label, value, onInput) {
    const input = el('input', { type: 'range', min: 0, max: 1, step: .05, value, oninput: () => onInput(+input.value) });
    return el('label', {}, el('span', { textContent: label }), input);
  },
  toggle(label, note, value, onChange) {
    const input = el('input', { type: 'checkbox', checked: value, onchange: () => onChange(input.checked) });
    return el('label', {}, el('span', {}, label, el('small', { textContent: note })), input);
  },

  creditLines: () => CREDITS.map(([role, ...names]) => [el('h2', { textContent: role }), ...names.map(n => el('p', { textContent: n }))]),
};
