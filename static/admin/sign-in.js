// The screens before the admin page: sign in, choose a password, and the first setup.
import { h, field } from './dom.js';
import { Problem, api } from './ask.js';
import { site, words } from '/words.js';

const tx = words('messages');

const call = (body) => api('', 'POST', body, '/api/sign-in');
export const password = (label, name, isNew) => field(label, h('input', { type: 'password', name, required: true, autocomplete: isNew ? 'new-password' : 'current-password', maxlength: 200 }), isNew && tx('At least 10 characters. Four random words are easy to remember and hard to guess.'));
export const link = (text, onclick) => h('button', { class: 'plain', type: 'button', onclick }, text);

export function screen(place, { title, intro, fields, action, submit, note = '', below = [] }) {
  const message = h('p', { class: 'error', role: 'alert' }, note);
  const button = h('button', { class: 'main', type: 'submit' }, action);
  const form = h(
    'form',
    {
      novalidate: true,
      oninput: () => (message.textContent = ''),
      onsubmit: async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(new FormData(form));
        const missing = [...form.elements].find((x) => x.required && !x.value.trim());
        if (missing) {
          message.textContent = tx('Fill in every field.');
          return missing.focus();
        }
        if ('again' in data && data.again !== data.password) return (message.textContent = tx('The two passwords are not the same.'));
        button.disabled = true;
        try {
          await submit(data, message);
        } catch (error) {
          message.textContent = error instanceof Problem ? error.message : tx('Something went wrong. Try again.');
          if (!(error instanceof Problem)) console.error(error);
        }
        button.disabled = false;
      },
    },
    fields,
    message,
    button,
  );
  place.replaceChildren(h('main', { class: 'welcome' }, site.logo && h('img', { src: site.logo, alt: site.company }), h('h1', {}, title), intro && h('p', {}, intro), form, below, h('p', { class: 'small' }, h('a', { href: '/' }, tx('Back to the website')))));
  form.querySelector('input:not([readonly])')?.focus();
}

/** done(user) opens the admin page. */
export function signIn(place, { email, code, fresh }, done, note) {
  const again = () => signIn(place, { email, code, fresh }, done);
  const finish = async (answer) => done((await answer).user);
  if (fresh && code) return setup(place, done);
  if (fresh) {
    return place.replaceChildren(h('main', { class: 'welcome' }, site.logo && h('img', { src: site.logo, alt: site.company }), h('h1', {}, 'Set up the admin page'), h('p', {}, 'This page has no owner yet. In Netlify, add an environment variable named ADMIN_SETUP_CODE. Its value is a code you make up, at least 12 characters long. Deploy the website again, then come back here.'), h('p', { class: 'small' }, h('a', { href: '/' }, 'Back to the website'))));
  }
  screen(place, {
    title: 'Admin',
    fields: [field('Email', h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username' })), password('Password', 'password')],
    action: 'Sign in',
    note,
    submit: (data) => finish(call({ action: 'in', ...data })),
    below: [
      email
        ? link('I forgot my password', () =>
            screen(place, {
              title: 'Forgot your password?',
              intro: 'We email you a link to choose a new one.',
              fields: field('Email', h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username' })),
              action: 'Send link',
              submit: async (data) => {
                await call({ action: 'forgot', ...data });
                signIn(place, { email, code, fresh }, done, 'If this address is on the team, the link is on its way.');
              },
              below: link('Back to sign in', again),
            }),
          )
        : h('p', { class: 'small' }, 'Forgot your password? Ask the owner for a new sign-in link.'),
      code && link('Use the setup code', () => setup(place, done, again)),
    ],
  });
}
function setup(place, done, back) {
  screen(place, {
    title: back ? 'Use the setup code' : 'Set up the admin page',
    intro: back ? 'For an owner who can no longer sign in. This gives you full access and a new password.' : 'You become the owner. After this you can add other people.',
    fields: [field('Setup code', h('input', { type: 'password', name: 'code', required: true, autocomplete: 'off' }), 'The value of ADMIN_SETUP_CODE in Netlify.'), field('Your name', h('input', { type: 'text', name: 'name', required: true, autocomplete: 'name', maxlength: 80 })), field('Your email', h('input', { type: 'email', name: 'email', required: true, autocomplete: 'username' })), password('New password', 'password', true), password('New password again', 'again')],
    action: back ? 'Save and sign in' : 'Create owner',
    submit: async (data) => done((await call({ action: 'setup', ...data })).user),
    below: back ? link('Back to sign in', back) : [],
  });
}
/** Someone opened the link from their invitation. */
export async function welcome(place, key, done, fail) {
  let person;
  try {
    person = await call({ action: 'look', link: key });
  } catch (error) {
    return fail(error instanceof Problem ? error.message : 'This link could not be opened.');
  }
  screen(place, {
    title: `Welcome, ${person.name}`,
    intro: 'Choose a password for the admin page.',
    fields: [field('Email', h('input', { type: 'email', name: 'email', value: person.email, readonly: true, autocomplete: 'username' })), password('Password', 'password', true), password('Password again', 'again')],
    action: 'Save and sign in',
    submit: async (data) => done((await call({ action: 'accept', link: key, password: data.password })).user),
  });
}
export const signOut = () => call({ action: 'out' });
export const newPassword = (old, next) => call({ action: 'password', old, password: next });
