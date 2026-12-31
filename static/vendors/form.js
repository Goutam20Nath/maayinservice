// Draws the vendor questions. Used by the registration page and by the vendor's own details.
import { h } from '/admin/dom.js';
import { DOCS, PARTS, docsFor, fieldsFor, kindOf, listFor, shown } from './fields.js';
import { words } from '/words.js';

const tx = words('vendors');

let n = 0;
/** chips: choices as buttons, as on the website. Otherwise as tick boxes. */
export function questions(v, { lists, chips, touch }) {
  const kind = kindOf(v);
  const redraw = [];
  const changed = () => {
    for (const again of redraw) again();
    touch?.();
  };
  const one = (f) => {
    const id = `q${++n}`;
    const label = `${f.label}${f.need ? '' : ' (optional)'}`;
    const set = (value) => {
      v[f.key] = value;
      changed();
    };
    let box;
    if (f.type === 'choice' || f.type === 'many' || f.type === 'list') {
      const own = f.type === 'list' ? [...new Set([...(lists[listFor(kind)] ?? []), ...(v.trades ?? [])])].map((x) => [x, x]) : Object.entries(f.options);
      const several = f.type !== 'choice';
      const input = ([value, name]) => h('label', { class: chips ? '' : 'tick' }, h('input', { type: several ? 'checkbox' : 'radio', name: id, checked: several ? v[f.key]?.includes(value) : v[f.key] === value, onchange: (e) => set(several ? (e.target.checked ? [...(v[f.key] ?? []), value] : v[f.key].filter((x) => x !== value)) : value) }), h('span', {}, name));
      box = h('fieldset', {}, h('legend', {}, label), f.hint && h('p', { class: chips ? 'count' : 'small' }, f.hint), h('div', { class: chips ? 'choices' : several ? 'ticks' : 'ticks few' }, own.map(input)));
    } else {
      const props = { id, value: v[f.key] ?? '', maxlength: f.type === 'number' ? undefined : f.max, placeholder: f.example ?? '', autocomplete: f.auto ?? 'off', oninput: (e) => set(e.target.value) };
      const input = f.type === 'long' ? h('textarea', { rows: f.rows ?? 3, ...props }) : h('input', { type: f.type === 'url' ? 'text' : (f.type ?? 'text'), ...(f.type === 'number' && { min: 0, max: f.max, inputmode: 'numeric' }), ...props });
      box = h('div', { class: 'field' }, h('label', { for: id }, label), input, f.hint && h(chips ? 'p' : 'small', { class: chips ? 'count' : '' }, f.hint));
    }
    box.dataset.key = f.key;
    if (f.when) {
      const look = () => (box.hidden = !shown(f, v));
      redraw.push(look);
      look();
    }
    return box;
  };
  return Object.entries(PARTS).map(([part, title]) => h('section', { class: 'part' }, h('h2', {}, title), fieldsFor(kind).filter((f) => f.part === part).map(one)));
}

/** One row for each paper that belongs to the answers. add(type, file) keeps or sends the file. */
export function papers(v, { chips, add, drop }) {
  const place = h('div', { class: 'papers' });
  const draw = () =>
    place.replaceChildren(
      ...[...new Set([...docsFor(v).map(([type]) => type), ...v.docs.map((d) => d.type)])].map((type) => {
        const input = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', 'aria-label': tx('Add: {label}', { label: DOCS[type].label }), onchange: () => input.files[0] && add(type, input.files[0], input) });
        return h('div', { class: 'paper' }, h('div', {}, h('strong', {}, DOCS[type].label), v.docs.filter((d) => d.type === type).map((d) => h('p', {}, h('span', {}, d.name), ' ', h('button', { class: chips ? 'text-button' : 'plain danger', type: 'button', 'aria-label': tx('Remove {name}', { name: d.name }), onclick: () => drop(d) }, tx('Remove'))))), h('label', { class: chips ? 'button small-button' : 'button' }, tx('Add file'), input));
      }),
    );
  draw();
  return { place, draw };
}
export const goTo = (root, key) => {
  const box = root.querySelector(`[data-key="${key}"]:not([hidden])`);
  box?.scrollIntoView({ block: 'center' });
  box?.querySelector('input, textarea')?.focus({ preventScroll: true });
};
