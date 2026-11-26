// Scroll story: each step is one room. Progress through a step walks into the room,
// and the last stretch of the step crossfades into the next room.
export const ROOMS = ['hero', 'core', 'mentors', 'labs', 'hydro', 'energy', 'together'];

const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export function initStory(stage, { steps, onStep }) {
  let active = -1;
  const update = () => {
    const mid = innerHeight / 2;
    let index = 0, local = 0;
    steps.forEach((s, i) => {
      const r = s.getBoundingClientRect();
      if (r.top <= mid) { index = i; local = clamp((mid - r.top) / r.height, 0, 1); }
    });
    stage.set(index, clamp((local - 0.72) / 0.28, 0, 1), local);
    if (index !== active) {
      active = index;
      steps.forEach((s, i) => s.classList.toggle('on', i === index));
    }
    onStep?.(index, local);
  };
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  update();
}
