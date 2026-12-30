// Sends the vendor registration.
const form = document.querySelector('[data-register]');
const error = form.querySelector('[data-error]');
const say = (words, at) => {
  error.textContent = words;
  error.hidden = false;
  at?.focus();
};
form.addEventListener('input', () => (error.hidden = true));
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = new FormData(form);
  const body = { action: 'register', ...Object.fromEntries(data), kinds: data.getAll('kinds'), trades: data.getAll('trades') };
  const at = (name) => form.elements[name]?.length ? form.elements[name][0] : form.elements[name];
  if (!body.company.trim()) return say('Add your company name.', at('company'));
  if (!body.name.trim()) return say('Add the name of the person we can contact.', at('name'));
  if (body.phone.replace(/\D/g, '').length < 10) return say('Add a phone number with area code.', at('phone'));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())) return say('Add your full email address.', at('email'));
  if (!body.kinds.length) return say('Choose what kind of vendor you are.', at('kinds'));
  if (!body.trades.length) return say('Choose at least one trade.', at('trades'));
  if (!body.insured) return say('Tell us whether you have liability insurance.', at('insured'));
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  try {
    const response = await fetch('/api/vendor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!response.ok) return say(response.status === 429 ? 'That was too many tries. Wait a minute and try again.' : (await response.json().catch(() => ({}))).message || 'Your registration was not sent. Try again in a minute.');
    const sent = document.querySelector('[data-sent]');
    form.hidden = true;
    sent.hidden = false;
    sent.focus();
  } catch {
    say('Your registration was not sent. Check your connection and try again.');
  } finally {
    button.disabled = false;
  }
});
