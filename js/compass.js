// Skills compass drawn in SVG: tap a skill and the needle swings to it.
const NS = 'http://www.w3.org/2000/svg';
const R = 168;

const svgEl = (tag, attrs = {}, text) => {
  const el = document.createElementNS(NS, tag);
  Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
  if (text) el.textContent = text;
  return el;
};

export function initCompass(svg, skills, onSelect) {
  drawFace(svg);
  const needle = svg.appendChild(svgEl('g', { class: 'needle' }));
  needle.append(svgEl('path', { d: 'M0 -150 L14 0 L0 18 L-14 0 Z', class: 'needle-n' }), svgEl('path', { d: 'M0 150 L10 0 L-10 0 Z', class: 'needle-s' }));
  svg.append(svgEl('circle', { r: 46, class: 'hub' }), svgEl('text', { y: 5, class: 'hub-t' }, 'The child'));
  const points = skills.map(([name], i) => drawPoint(svg, name, i, skills.length));
  let turn = 0;
  const select = i => {
    const target = i * 45;
    turn += ((target - (turn % 360) + 540) % 360) - 180;
    needle.style.transform = `rotate(${turn}deg)`;
    points.forEach((p, j) => p.classList.toggle('on', j === i));
    onSelect(i);
  };
  points.forEach((p, i) => p.addEventListener('click', () => select(i)));
  select(0);
}

function drawFace(svg) {
  svg.append(svgEl('circle', { r: 250, class: 'rim' }), svgEl('circle', { r: 232, class: 'face' }), svgEl('circle', { r: R, class: 'track' }));
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2, long = i % 9 === 0, r1 = 232, r2 = long ? 214 : 222;
    svg.append(svgEl('line', { x1: Math.sin(a) * r1, y1: -Math.cos(a) * r1, x2: Math.sin(a) * r2, y2: -Math.cos(a) * r2, class: 'tick' }));
  }
}

function drawPoint(svg, name, i, count) {
  const a = (i / count) * Math.PI * 2, x = Math.sin(a) * R, y = -Math.cos(a) * R;
  const g = svg.appendChild(svgEl('g', { class: 'pt', tabindex: 0, role: 'button', 'aria-label': name }));
  g.append(svgEl('circle', { cx: x, cy: y, r: 30, class: 'pt-dot' }), svgEl('text', { x, y: y + 6, class: 'pt-n' }, String(i + 1).padStart(2, '0')));
  g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') g.dispatchEvent(new Event('click')); });
  return g;
}
