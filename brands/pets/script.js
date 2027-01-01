// Choosing a pet turns the front page over to it. The choice is remembered in this browser.
const picks = document.querySelector('[data-picks]');
const pets = [...document.querySelectorAll('[data-pet]')];
if (picks) {
  const cards = [...picks.querySelectorAll('.card')];
  const title = picks.querySelector('[data-picks-title]');
  const all = picks.querySelector('[data-picks-all]');
  const before = { href: all.getAttribute('href'), text: all.textContent };
  const show = (pet, name) => {
    let left = 8;
    cards.forEach((c) => {
      const fits = pet ? c.dataset.groups.split(' ').includes(pet) && left > 0 : !c.classList.contains('extra');
      if (fits) left -= 1;
      c.classList.toggle('in', fits);
    });
    // The category strip follows the choice too.
    document.querySelectorAll('.rail li').forEach((li) => (li.hidden = Boolean(pet) && !li.dataset.groups.split(' ').includes(pet)));
    title.textContent = pet ? tx('For {name}', { name: name.toLowerCase() }) : title.dataset.any;
    all.href = pet ? `${before.href}#for-${pet}` : before.href;
    all.textContent = pet ? tx('See everything for {name}', { name: name.toLowerCase() }) : before.text;
  };
  picks.classList.add('live');
  show();
  pets.forEach((p) =>
    p.addEventListener('change', () => {
      show(p.value, p.closest('label').textContent.trim());
      try { localStorage.setItem('maayin-pet', p.value); } catch { /* storage is blocked */ }
    }),
  );
  let known = '';
  try { known = localStorage.getItem('maayin-pet') ?? ''; } catch { /* storage is blocked */ }
  const last = pets.find((p) => p.value === known);
  if (last) {
    last.checked = true;
    show(last.value, last.closest('label').textContent.trim());
  }
}

// The size finder: the tape goes round the chest, the dog grows, the size follows.
const finder = document.querySelector('[data-finder]');
if (finder) {
  const guide = JSON.parse(finder.querySelector('[data-guide]').textContent);
  const range = finder.querySelector('input');
  const body = finder.querySelector('.body');
  const draw = () => {
    const n = Number(range.value);
    const g = guide.find((x) => n <= x.to) ?? guide.at(-1);
    const share = (n - range.min) / (range.max - range.min);
    if (body) body.style.scale = 0.42 + share * 0.58; // not when the owner chose a picture instead of the dog
    finder.querySelector('[data-inches]').textContent = tx('{n} inches', { n });
    finder.querySelector('[data-size]').textContent = tx('Size {size}', { size: g.size });
    finder.querySelector('[data-like]').textContent = tx('Back {back}, such as a {like}', { back: g.back, like: g.like });
  };
  range.addEventListener('input', draw);
  finder.hidden = false;
  draw();
}
