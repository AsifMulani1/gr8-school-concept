// Boots the campus scene, the scroll story and the infographic sections.
import { SKILLS, HORIZONS, JOURNEY, CLOCK, YEARS, PHASES } from './data.js';
import { initCompass } from './compass.js';

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const el = (tag, cls, html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });

document.fonts.ready.then(boot);

async function boot() {
  buildJourney();
  buildHorizons();
  setupCompass();
  buildGrow();
  initCounters();
  initReveal();
  initForm();
  await startCampus();
}

async function startCampus() {
  const stage = $('.stage');
  if (!webglOk()) { stage.classList.add('fallback'); return; }
  const [{ DepthStage }, { ROOMS, initStory }] = await Promise.all([import('./depth-stage.js'), import('./story.js')]);
  const depth = new DepthStage(stage, ROOMS);
  await depth.ready();
  stage.classList.add('ready');
  if (matchMedia('(pointer: coarse)').matches) $('.hint').textContent = 'Drag sideways to look around';
  const journey = $$('[data-journey-list] li');
  initStory(depth, {
    steps: $$('.step'),
    onStep(index, local) {
      $('[data-clock] span').textContent = CLOCK[index];
      if (index === 4) journey.forEach((li, i) => li.classList.toggle('on', i === Math.min(Math.floor(local * 5.5), 4)));
    },
  });
}

function webglOk() {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

function buildJourney() {
  $('[data-journey-list]').replaceChildren(...JOURNEY.map(([title, img], i) =>
    el('li', i ? '' : 'on', `<img src="assets/${img}" alt="" loading="lazy"><span><em>${i + 1}</em>${title}</span>`)));
}

function buildHorizons() {
  $('[data-horizons]').replaceChildren(...HORIZONS.map((h, i) => el('li', '', `<em>${String(i + 1).padStart(2, '0')}</em>${h}`)));
}

function setupCompass() {
  initCompass($('[data-compass]'), SKILLS, i => {
    const [skill, cap, ex] = SKILLS[i];
    $('[data-skill]').textContent = skill;
    $('[data-cap]').textContent = cap;
    $('[data-ex]').textContent = ex;
    const b = $('[data-bearing]');
    b.classList.remove('flash');
    void b.offsetWidth;
    b.classList.add('flash');
  });
}

// One column per year; a grade opens the year after the one below it.
function buildGrow() {
  const grow = $('[data-grow]');
  const cols = YEARS.map((year, y) => {
    const col = el('div', 'year');
    const stack = col.appendChild(el('div', 'stack'));
    PHASES.forEach(p => p.grades.forEach(g => {
      const opens = Math.max(g - 8, 0);
      if (opens > y) return;
      const pill = stack.appendChild(el('span', `pill ${p.cls}${opens === y ? ' new' : ''}`, `${g}`));
      pill.style.transitionDelay = `${y * 0.25 + (g - 6) * 0.05}s`;
    }));
    col.appendChild(el('p', 'note', `${year}–${String(+year + 1).slice(2)}`));
    return col;
  });
  const legend = el('div', 'legend', PHASES.map(p => `<span class="${p.cls}"><i></i>Grades ${p.grades[0]}–${p.grades.at(-1)} · ${p.name}</span>`).join(''));
  grow.replaceChildren(el('div', 'years'), legend);
  grow.firstChild.append(...cols);
}

function initCounters() {
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    io.unobserve(e.target);
    const to = +e.target.dataset.count, from = +(e.target.dataset.from || 0), t0 = performance.now();
    const step = now => {
      const k = Math.min((now - t0) / 1500, 1);
      e.target.textContent = Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), { threshold: 0.6 });
  $$('[data-count]').forEach(n => io.observe(n));
}

function initReveal() {
  const io = new IntersectionObserver(entries => entries.forEach(e => e.isIntersecting && e.target.classList.add('in')), { threshold: 0.25 });
  $$('.sec').forEach(n => io.observe(n));
}

function initForm() {
  const form = $('[data-form]');
  $$('.grades button', form).forEach(b => b.addEventListener('click', () => $$('.grades button', form).forEach(x => x.classList.toggle('on', x === b))));
  form.addEventListener('submit', e => {
    e.preventDefault();
    $('[data-form-note]').textContent = 'Mockup: nothing was sent';
  });
}
