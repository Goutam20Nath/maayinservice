// Texts and settings of every page. The forms are drawn from schema.json.
import { h, field } from './dom.js';
import { edit, show, typing } from './admin.js';
import { photo } from './products.js';

export const schema = fetch('/admin/schema.json').then((r) => r.json());
const open = new Set();
const initial = (fields) => Object.fromEntries(fields.filter((f) => 'default' in f || f.widget === 'list').map((f) => [f.name, f.default ?? []]));

/** node = { value, change }: change makes sure everything around the value exists before it is set. */
function draw(node, fields) {
  return fields.map((f) => {
    const { value, change } = node;
    const now = value?.[f.name];
    const set = (next) => change((at) => (at[f.name] = next));
    const label = `${f.label ?? f.name}${f.required === false || f.widget === 'boolean' ? '' : ' *'}`;
    const text = (props = {}) => h('input', { type: 'text', value: now ?? '', onchange: (e) => set(e.target.value.trim()), ...props });
    switch (f.widget) {
      case 'hidden':
        return null;
      case 'text':
        return field(label, h('textarea', { rows: 3, value: now ?? '', onchange: (e) => set(e.target.value.trim()) }), f.hint);
      case 'boolean':
        return h('label', { class: 'tick' }, h('input', { type: 'checkbox', checked: now ?? f.default ?? false, onchange: (e) => set(e.target.checked) }), h('span', {}, label, f.hint && h('small', {}, f.hint)));
      case 'number':
        return field(label, h('input', { type: 'number', value: now ?? '', min: f.min, max: f.max, step: f.step ?? 'any', onchange: (e) => (e.target.checkValidity() && e.target.value !== '' ? set(Number(e.target.value)) : (e.target.value = now ?? '')) }), f.hint);
      case 'color':
        return field(label, h('input', { type: 'color', value: now ?? '#000000', onchange: (e) => set(e.target.value.toUpperCase()) }), f.hint);
      case 'select':
        return field(label, h('select', { onchange: (e) => set(e.target.value) }, f.options.map((o) => h('option', { value: o.value ?? o, selected: (o.value ?? o) === (now ?? f.default) }, o.label ?? o))), f.hint);
      case 'image':
        return h('div', { class: 'field one-photo' }, h('span', {}, label), photo(value ?? {}, () => value?.name || value?.title || f.label, f.name, set, f.clear), f.hint && h('small', {}, f.hint));
      case 'object': {
        const child = { value: now ?? {}, change: (make) => change((at) => make((at[f.name] ??= {}))) };
        return h('fieldset', { class: 'inner' }, h('legend', {}, f.label), f.hint && h('small', {}, f.hint), draw(child, f.fields));
      }
      case 'list':
        return f.field ? field(`${label}, one on each line`, h('textarea', { rows: 4, value: (now ?? []).join('\n'), onchange: (e) => set(e.target.value.split('\n').map((x) => x.trim()).filter(Boolean)) }), f.hint) : list(f, now ?? [], change);
      default:
        return field(label, text(), f.hint);
    }
  });
}
function list(f, items, change) {
  const type = (item) => f.types?.find((t) => t.name === item[f.typeKey ?? 'type']);
  const name = (item) => {
    const kind = type(item);
    const main = f.summary?.replace(/\{\{(?:fields\.)?([\w.]+)\}\}/g, (_, key) => item[key] ?? '').trim();
    return [kind?.label, kind ? item.heading : main].filter(Boolean).join(': ') || `New ${f.label_singular ?? 'item'}`;
  };
  const act = (make) => (change((at) => make((at[f.name] ??= []))), show());
  const add = (item) => act((all) => {
    all.push(item);
    open.add(item);
  });
  const one = f.label_singular ?? 'item';
  return h(
    'fieldset',
    { class: 'inner' },
    h('legend', {}, f.label),
    f.hint && !/^Drag/.test(f.hint) && h('small', {}, f.hint),
    items.map((item, n) =>
      h(
        'details',
        { open: open.has(item), ontoggle: (e) => (e.target.open ? open.add(item) : open.delete(item)) },
        h('summary', {}, name(item)),
        draw({ value: item, change: (make) => change(() => make(item)) }, type(item)?.fields ?? f.fields ?? []),
        h('div', { class: 'row' }, n > 0 && h('button', { class: 'plain', type: 'button', onclick: () => act((all) => all.splice(n - 1, 0, ...all.splice(n, 1))) }, 'Move up'), n < items.length - 1 && h('button', { class: 'plain', type: 'button', onclick: () => act((all) => all.splice(n + 1, 0, ...all.splice(n, 1))) }, 'Move down'), h('button', { class: 'plain danger', type: 'button', onclick: () => act((all) => all.splice(n, 1)) }, `Delete ${one}`)),
      ),
    ),
    f.types
      ? h('select', { 'aria-label': `Add ${one}`, onchange: (e) => e.target.value && add({ [f.typeKey ?? 'type']: e.target.value, ...initial(f.types.find((t) => t.name === e.target.value).fields) }) }, h('option', { value: '' }, `Add ${one}`), f.types.map((t) => h('option', { value: t.name }, t.label)))
      : h('div', {}, h('button', { type: 'button', onclick: () => add(initial(f.fields)) }, `Add ${one}`)),
  );
}

export function settings({ id = 'settings', docs }) {
  const main = h('main', { class: 'wrap', oninput: typing }, h('p', { role: 'status' }, 'Opening'));
  schema.then((files) => {
    const file = files.find((f) => f.name === id) ?? files[0];
    const doc = docs[file.file];
    main.replaceChildren(
      h('div', { class: 'title' }, h('h1', {}, 'Settings')),
      h('nav', { class: 'tabs', 'aria-label': 'Page' }, files.map((f) => h('a', { href: `#settings/${f.name}`, 'aria-current': f === file && 'page' }, f.label))),
      doc ? h('div', { class: 'form narrow settings' }, h('h2', {}, file.label), draw({ value: doc, change: (make) => edit(() => make(doc)) }, file.fields)) : h('p', {}, 'This page is not on the website yet. Upload the latest website files first.'),
    );
  });
  return main;
}
