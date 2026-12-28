/** Something that's pulled toward a spot and swings a little before it rests. */
export type Spring = { x: number; speed: number; to: number };

export const spring = (x = 0): Spring => ({ x, speed: 0, to: x });

/** Moves it along. `pull` is how hard it's pulled, `drag` how soon it stops swinging. */
export function swing(it: Spring, pull: number, drag: number, seconds: number) {
  // Small even steps, so it moves the same on a slow phone.
  for (let left = Math.min(0.05, seconds); left > 0; left -= 0.004) {
    const dt = Math.min(left, 0.004);
    it.speed += ((it.to - it.x) * pull - it.speed * drag) * dt;
    it.x += it.speed * dt;
  }
}

/** True once it's close enough to stop, and then it's put exactly there. */
export function rested(it: Spring, close = 0.002) {
  if (Math.abs(it.to - it.x) > close || Math.abs(it.speed) > close * 10) return false;
  it.x = it.to;
  it.speed = 0;
  return true;
}

/** Calls `step` every frame until it says it's done. Returns a way to start it and one to stop it. */
export function frames(step: (seconds: number) => boolean) {
  let raf = 0;
  let last = 0;
  const tick = (now: number) => {
    const seconds = (now - last) / 1000;
    last = now;
    raf = step(seconds) ? 0 : window.requestAnimationFrame(tick);
  };
  return {
    go() {
      if (raf) return;
      last = performance.now();
      raf = window.requestAnimationFrame(tick);
    },
    stop() {
      window.cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
