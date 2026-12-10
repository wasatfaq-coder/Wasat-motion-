/* global document, matchMedia, clearInterval, setInterval, location, addEventListener */
// Browser runtime for the generated static file. Panels have no unlock conditions.
const tabs = [...document.querySelectorAll('[data-part]')];
const panels = new Map([...document.querySelectorAll('[data-panel]')].map(panel => [panel.dataset.panel, panel]));
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let selected;

function player(panel) {
  const frames = [...panel.querySelectorAll('[data-frame]')];
  const captions = [...panel.querySelectorAll('[data-caption]')].map(el => el.textContent);
  const choices = [...panel.querySelectorAll('[data-choice]')];
  const result = panel.querySelector('[data-result]');
  const range = panel.querySelector('[data-range]');
  const output = panel.querySelector('[data-value]');
  let step = 0;
  let timer;
  const last = frames.length - 1;

  function show(next) {
    step = next;
    frames.forEach((frame, i) => frame.hidden = i !== step);
    choices.forEach((choice, i) => choice.setAttribute('aria-pressed', String(i === step)));
    if (range) {
      range.value = String(step);
      output.value = Math.round(step * 100 / last) + '%';
      range.setAttribute('aria-valuetext', output.value);
    }
    if (result.textContent !== captions[step]) result.textContent = captions[step];
  }
  function stop() { clearInterval(timer); }
  function reset() { stop(); show(0); }
  choices.forEach((b, i) => b.addEventListener('click', () => show(i)));
  range?.addEventListener('input', () => show(Number(range.value)));
  panel.querySelector('[data-reset]')?.addEventListener('click', reset);
  panel.querySelector('[data-play]')?.addEventListener('click', () => {
    reset();
    if (reduced.matches) return show(last);
    // Holds each meaningful position long enough to see the response.
    timer = setInterval(() => { show(step + 1); if (step === last) stop(); }, 420);
  });
  show(0);
  return {stop};
}

const players = new Map([...panels].map(([id, panel]) => [id, player(panel)]));
function select(id) {
  if (!panels.has(id)) id = tabs[0].dataset.part;
  if (selected !== id) players.get(selected)?.stop();
  selected = id;
  tabs.forEach(tab => {
    const active = tab.dataset.part === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    panels.get(tab.dataset.part).hidden = !active;
  });
}
function go(tab) {
  const id = tab.dataset.part;
  select(id);
  if (location.hash !== '#'+id) location.hash = id;
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => go(tab));
  tab.addEventListener('keydown', event => {
    const ends = {Home: 0, End: tabs.length - 1, ArrowLeft: (i+tabs.length-1)%tabs.length, ArrowRight: (i+1)%tabs.length};
    if (!Object.hasOwn(ends,event.key)) return;
    event.preventDefault();
    tabs[ends[event.key]].focus();
    go(tabs[ends[event.key]]);
  });
});
const fromUrl = () => select(location.hash.slice(1));
addEventListener('hashchange', fromUrl);
fromUrl();
