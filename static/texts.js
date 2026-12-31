// The owner's own wording for the texts that the scripts of a page write. The page brings it along, in #words.
const ownWords = JSON.parse(document.getElementById('words')?.textContent ?? '{}');
/** tx('Only {n} left', { n: 3 }). The same as in words.js, for pages without modules. */
window.tx = (text, values = {}) => {
  const key = text.trim();
  const now = Object.hasOwn(ownWords, key) ? ownWords[key] : key;
  return `${/^\s*/.exec(text)[0]}${now}${/\s*$/.exec(text)[0]}`.replace(/\{(\w+)\}/g, (all, name) => (Object.hasOwn(values, name) ? String(values[name] ?? '') : all));
};
