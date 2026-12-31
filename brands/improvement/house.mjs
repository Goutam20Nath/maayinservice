// The house on the front page, cut open like an architect's section drawing.
// Every part belongs to a service, found by a word in its name, so services can be renamed or added in /admin.
const parts = [
  {
    words: /remodel|addition|kitchen/i,
    draw: `<path class="fill" d="M258 322h384v118H258z"/>
    <path d="M276 440v-46h150v46M276 394h150M326 394v46M376 394v46M276 340h64v30h-64zM340 340h64v30h-64zM404 358h22"/>
    <path d="M456 440v-40h112v40M448 400h128M470 440v-26M512 440v-26M554 440v-26"/><path d="M480 322v26M544 322v26M470 358a10 10 0 0 1 20 0zM534 358a10 10 0 0 1 20 0z"/>
    <path d="M594 440v-84h36v84M602 366h20v26h-20z"/>`,
  },
  {
    words: /finish|paint|drywall/i,
    draw: `<path class="fill" d="M258 194h186v116H258z"/>
    <path class="tone" d="M258 194h104l-14 30 12 28-16 26 12 32h-98z"/>
    <path d="M388 310l22-84 22 84M394 288h32M400 264h20M405 244h10"/><path d="M352 236h26v-12M330 224h48v24h-48zM364 248v0"/>`,
  },
  {
    words: /plumb|electric|hvac/i,
    draw: `<path class="fill" d="M456 194h186v116H456zM528 452h114v88H528z"/>
    <path d="M476 280h92v10a16 16 0 0 1-16 16h-60a16 16 0 0 1-16-16zM486 280v-46a10 10 0 0 1 20 0"/><path d="M598 230h26v44h-26zM598 252h26M611 274v36"/>
    <path class="run" d="M584 540v-24h-18M584 516V310M584 310h27M584 310h-54v-4"/><path d="M546 484h30v56h-30zM546 498h30M556 512h10"/>`,
  },
  {
    words: /roof|siding|window/i,
    draw: `<path class="fill" d="M450 54L222 190h30L450 76l198 114h30z"/><path class="fill" d="M556 82h36v56l-36-22zM550 74h48v10h-48z"/>
    <path d="M252 190v250M648 190v250M246 214h6M246 238h6M246 262h6M246 286h6M246 310h6M246 334h6M246 358h6M246 382h6M246 406h6M648 214h6M648 238h6M648 262h6M648 286h6M648 310h6M648 334h6M648 358h6M648 382h6M648 406h6"/>
    <path d="M280 156l-8-13M320 132l-8-13M360 108l-8-13M400 84l-8-13M500 84l8-13M540 108l8-13M620 156l8-13"/>`,
  },
  {
    words: /yard|patio|pool|garden/i,
    draw: `<path class="fill" d="M678 440h210v20h-18v52a10 10 0 0 1-10 10h-92a10 10 0 0 1-10-10v-52h-80z"/><path class="water" d="M758 470h112v42a10 10 0 0 1-10 10h-92a10 10 0 0 1-10-10z"/>
    <path d="M758 470q14-8 28 0t28 0 28 0 28 0"/><path d="M690 440v-26h40v26M690 414v-22M730 426h14v14"/>
    <path class="fill" d="M836 440v-70M836 370c-34 0-46-30-30-52-6-34 40-56 58-28 34-4 44 44 14 58-6 16-22 22-42 22z"/>`,
  },
  {
    words: /insul|waterproof|radon/i,
    draw: `<path class="fill" d="M258 452h258v88H258z"/><path class="fill" d="M274 184L450 84l176 100z"/>
    <path d="M296 176q8-12 16 0t16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0 16 0"/>
    <path d="M270 452v88M270 464q12 7 0 14 12 7 0 14 12 7 0 14 12 7 0 14 12 7 0 14"/><path d="M300 540v-26h54v26M354 540v-44h40v44M300 526h54"/>`,
  },
  {
    words: /handy|clean|repair/i,
    draw: `<path class="fill" d="M46 396h132v44H46z"/><path d="M36 396h152M60 440v-44M164 440v-44"/><path class="fill" d="M66 396v-26h54v26zM80 370v-10h26v10M66 382h54"/>
    <path d="M136 396v-16h28M136 380l28-8v8M196 440l34-190M218 440l34-190M200 418h22M206 386h22M212 354h22M217 322h22M223 290h22"/>`,
  },
];

/** Returns the drawing and, for every part, the service it stands for. */
export function house(services, { esc, tx, opener }) {
  const taken = new Set();
  const zones = parts.map((part) => {
    const service = services.find((s) => part.words.test(s.name) && !taken.has(s));
    if (!service) return `<g class="still">${part.draw}</g>`;
    taken.add(service);
    return `<a class="zone" ${opener(service)} data-zone="${service.id}" aria-label="${esc(service.name)}">${part.draw}</a>`;
  });
  const order = [5, 0, 1, 2, 3, 4, 6]; // what stands behind comes first
  return `<svg class="house" viewBox="20 40 880 516" role="group" aria-label="${tx('A house cut open. Choose a part to see the service.')}">
  <path class="earth" d="M20 440h232v112h396V440h30M888 440h12M20 440v0"/>
  ${order.map((n) => zones[n]).join('\n  ')}
  <path class="wall" d="M252 440v106h396V440M252 446h396M252 316h396M252 190h396M450 190v126M522 446v100"/>
</svg>`;
}
