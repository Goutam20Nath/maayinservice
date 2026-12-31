// The owner's own wording for the small texts of the website: labels, buttons, messages and emails.
// The code holds the standard text, tx('Add to bag'). What was changed in the admin area, under Words, takes its place.
// build.mjs writes words-data.js from content/words.json. Browsers, the build and the functions all read it.
import data from './words-data.js';

/** The company name, the logo and the name of every business, for pages that are not written by build.mjs. */
export const site = data.site;

/** words('baby') gives tx for one part of the website. {n} in a text is filled in: tx('Only {n} left', { n: 3 }). */
export const words = (part) => (text, values) => {
  const own = data.changes[part];
  const key = text.trim();
  const now = own && Object.hasOwn(own, key) ? own[key] : key;
  // Spaces at the ends join a text to its neighbors, so they always stay.
  const whole = text.slice(0, text.length - text.trimStart().length) + now + (key ? text.slice(text.trimEnd().length) : '');
  return values ? whole.replace(/\{(\w+)\}/g, (all, name) => (Object.hasOwn(values, name) ? String(values[name] ?? '') : all)) : whole;
};
