import { createDissolve } from "./dissolve";

type Frames = { frames: string[]; accent?: string[] };

export type Playback = {
  fps: number;
  /** Where to load the frames from, unless they are given. */
  src?: string;
  frames?: string[];
  accents?: string[];
  /** "hover": animate while the nearest [data-art-host] is hovered or focused, or centered on
   *  a touch screen. "visible": animate while on screen. */
  mode: "hover" | "visible";
};

export type ArtElements = {
  root: HTMLElement;
  base: HTMLPreElement;
  accent: HTMLPreElement;
  photo: HTMLImageElement | null;
  canvas: HTMLCanvasElement | null;
};

// A card with a photo alternates between the scene and the photo.
const SCENE_MS = 10400;
const CYCLE_MS = SCENE_MS + 6800;
const DISSOLVE_MS = 1240;
// On touch screens a card shows its photo after sitting this much in view for this long.
const CENTERED = 0.85;
const REVEAL_DELAY_MS = 700;

const cache = new Map<string, Promise<Frames>>();

function load(src: string) {
  if (!cache.has(src))
    cache.set(
      src,
      fetch(src).then((response) => {
        if (!response.ok) throw new Error("art");
        return response.json();
      }),
    );
  return cache.get(src)!;
}

/** The scene's frames. Text only ever goes in through textContent, never as markup. */
function createFilm({ base, accent }: ArtElements, { src, frames, accents, fps }: Playback) {
  let data: Frames | null = frames ? { frames, accent: accents } : null;
  let raf = 0;
  let index = 0;
  let last = 0;
  const show = (i: number) => {
    index = i;
    base.textContent = data!.frames[i];
    accent.textContent = data!.accent?.[i] ?? "";
  };
  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (now - last < 1000 / fps) return;
    last = now;
    show((index + 1) % data!.frames.length);
  };
  return {
    async load() {
      if (!data && src) data = await load(src).catch(() => null);
    },
    play() {
      if (data && !raf) raf = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
    rewind() {
      if (data && index) show(0);
    },
  };
}

/** Turns the scene into the photo and back, cell by cell. */
function createSwap(elements: ArtElements, scale: () => number, onEnd: () => void) {
  const { root, base, accent, photo, canvas } = elements;
  const dissolve = photo && canvas ? createDissolve(root, base, accent, canvas, photo) : null;
  let progress = 1; // 1 is the scene, 0 the photo.
  let target = 1;
  let raf = 0;
  let last = 0;
  const set = (value: number) => {
    progress = value;
    root.dataset.state = value >= 1 ? "ascii" : value <= 0 ? "photo" : "between";
  };
  const step = (now: number) => {
    const left = target - progress;
    set(progress + Math.sign(left) * Math.min(Math.abs(left), (now - last) / DISSOLVE_MS));
    last = now;
    if (root.dataset.state === "between") dissolve?.draw(progress, scale());
    if (progress !== target) raf = requestAnimationFrame(step);
    else {
      raf = 0;
      onEnd();
    }
  };
  set(1);
  return {
    get progress() {
      return progress;
    },
    to(value: number, instant: boolean) {
      target = value;
      if (instant) set(value);
      else if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(step);
      }
    },
    stop: () => cancelAnimationFrame(raf),
  };
}

/** Rounded glyph widths make small text too narrow or wide; scales the grid to fit its box. */
function fitGrid({ root, base, accent }: ArtElements) {
  base.style.transform = accent.style.transform = "";
  const width = base.scrollWidth;
  const wanted = root.clientWidth * 0.93;
  const scale = width && wanted ? Math.min(1.2, wanted / width) : 1;
  if (Math.abs(scale - 1) <= 0.01) return 1;
  base.style.transform = accent.style.transform = `scale(${scale})`;
  return scale;
}

/** Animates one scene until the returned function is called. */
export function playArt(elements: ArtElements, playback: Playback) {
  const { root, photo } = elements;
  const { mode } = playback;
  const host = root.closest<HTMLElement>("[data-art-host]") ?? root;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const touch = matchMedia("(hover: none)");
  let scale = 1;
  let visible = false;
  let wanted = mode === "visible"; // Hovered, focused or centered.
  let photoPhase = false;
  let cycleTimer = 0;
  let revealTimer = 0;
  const film = createFilm(elements, playback);
  const swap = createSwap(
    elements,
    () => scale,
    () => update(),
  );

  function stopCycle() {
    clearTimeout(cycleTimer);
    cycleTimer = 0;
  }
  // The wall clock sets the phase, so every card on the page switches at the same moment.
  function cycle() {
    stopCycle();
    if (touch.matches || reduce.matches || !visible || wanted) return;
    const phase = Date.now() % CYCLE_MS;
    const showPhoto = phase >= SCENE_MS;
    // A photo that has not loaded yet joins at the next photo phase.
    photoPhase = showPhoto && !!photo?.complete && photo.naturalWidth > 0;
    const next = (showPhoto ? CYCLE_MS : SCENE_MS) - phase + 20;
    cycleTimer = window.setTimeout(() => {
      cycle();
      update();
    }, next);
  }

  async function updatePhotoCard() {
    if (!visible || wanted || reduce.matches) photoPhase = false;
    if (visible) await film.load();
    if (!cycleTimer) cycle();
    const showPhoto = visible && (wanted || photoPhase);
    const target = showPhoto ? 0 : 1;
    if (showPhoto || swap.progress < 1) {
      film.stop();
      if (swap.progress !== target) swap.to(target, reduce.matches);
    } else if (visible && !reduce.matches) film.play();
    else film.stop();
  }
  async function updateScene() {
    if (wanted && visible) await film.load();
    const active = wanted && visible;
    if (active && !reduce.matches) film.play();
    else film.stop();
    if (!active && mode === "hover") film.rewind();
  }
  const update = photo ? updatePhotoCard : updateScene;

  function revealLater() {
    if (wanted || revealTimer) return;
    revealTimer = window.setTimeout(() => {
      revealTimer = 0;
      wanted = true;
      update();
    }, REVEAL_DELAY_MS);
  }
  function cancelReveal() {
    clearTimeout(revealTimer);
    revealTimer = 0;
    wanted = false;
  }
  const seen = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) stopCycle();
      const centered = entry.intersectionRatio > CENTERED;
      if (mode === "hover" && touch.matches) {
        if (!photo) wanted = centered;
        else if (centered) revealLater();
        else cancelReveal();
      }
      update();
    },
    { threshold: [0, CENTERED] },
  );
  const fit = () => {
    scale = fitGrid(elements);
  };
  const resized = new ResizeObserver(fit);
  const enter = () => {
    wanted = true;
    update();
  };
  const leave = () => {
    if (touch.matches) return;
    wanted = false;
    // Rejoin the shared clock, in step with the other cards.
    photoPhase = false;
    stopCycle();
    update();
  };

  seen.observe(root);
  resized.observe(root);
  document.fonts?.ready.then(fit);
  const listeners = new AbortController();
  const { signal } = listeners;
  reduce.addEventListener("change", update, { signal });
  if (mode === "hover") {
    for (const event of ["pointerenter", "focusin"])
      host.addEventListener(event, enter, { signal });
    for (const event of ["pointerleave", "focusout"])
      host.addEventListener(event, leave, { signal });
  }
  return () => {
    seen.disconnect();
    resized.disconnect();
    listeners.abort();
    film.stop();
    swap.stop();
    stopCycle();
    clearTimeout(revealTimer);
  };
}
