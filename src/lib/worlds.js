// Pass 8: each work card is a window into its own endless pixel world.
// This file holds the logic that the card shader needs and that tests can check
// without WebGL: the scene of each card, the parallax layers, the camera travel,
// the wrap that makes the loop seamless and the frame pacing.
//
// Method (after Meng To's "endless riding parallax" and "particles and sky"
// notes, used as reference only): one travel distance per card drives every
// layer; a layer at a larger depth moves less on the screen; the sky stays put.
// No fisheye (Tony's rule, task a4955d03): parallax depth only.

/** The scene of each card visual. Other visuals use scene 0. */
const mod = (a, n) => ((a % n) + n) % n;

export const SCENES = { "network-graph": 0, "flow-columns": 1, waveform: 2 };
export const sceneOf = (kind) => SCENES[kind] ?? 0;

/** The number of parallax layers: sky, far, mid-far, mid, near, particles. */
export const LAYERS = 6;
/**
 * Screen speed of each layer in art pixels per second (1 art pixel = 2 CSS px).
 * All speeds are multiples of 0.5, so the full world repeats every LOOP seconds.
 */
export const SPEED = [0.5, 1.5, 3, 6, 10, 14];
/** How far the camera steer (tilt or scroll, -1..1) moves each layer, in art pixels. */
export const STEER_X = [0, 1, 2, 3, 5, 7];
export const STEER_Y = [0, 0, 1, 1, 2, 3];
/** Every layer pattern repeats after REPEAT art pixels (a power of 2). */
export const REPEAT = 2048;
/** The world repeats after LOOP seconds of travel: REPEAT / 0.5. */
export const LOOP = REPEAT / 0.5;
/** The camera's forward speed over the 3D floor, in world units per second (a multiple of 0.5). */
export const FWD_SPEED = 2.5;
/** The forward position of the camera on the floor, wrapped at REPEAT world units. */
export const forward = (travel) => mod(travel * FWD_SPEED, REPEAT);
/** The travel time of the still frame (reduced motion). */
export const STILL_TIME = 21;
/**
 * Frames per second when the page is slow (back-off level 1, see backoff): the world travels
 * at 30 (20 on a phone); a tilt or lift draws at 40. At level 0 (pass 9) the worlds draw at
 * the display rate: each browser frame, so the forward motion is smooth.
 */
export const FPS_TRAVEL = 30;
export const FPS_MOVING = 40;
export const FPS_PHONE = 20;


/**
 * The layer offsets for the shader, in whole art pixels: [x0, y0, x1, y1, ...].
 * x = the travel of the layer, wrapped at REPEAT, plus the steer; y = the steer.
 * Whole pixels keep the pixel art crisp: a layer moves one art pixel at a time.
 */
export function layerOffsets(
  travel,
  steerX = 0,
  steerY = 0,
  out = new Float32Array(LAYERS * 2),
) {
  for (let i = 0; i < LAYERS; i++) {
    out[i * 2] = Math.floor(
      mod(travel * SPEED[i], REPEAT) + steerX * STEER_X[i],
    );
    out[i * 2 + 1] = Math.round(steerY * STEER_Y[i]);
  }
  return out;
}

/**
 * Advance the travel of a card by dt seconds. The travel stops while the card is
 * off screen; with reduced motion the card shows the still frame. The travel is
 * kept below LOOP, so the number never grows (the world at LOOP is the world at 0).
 */
export function advance(travel, dt, { visible = true, reduced = false } = {}) {
  if (reduced) return STILL_TIME;
  if (!visible) return travel;
  // The real time that passed (pass 9: no step cap, so the speed is even). Only a gap of
  // more than 1 s (a pause: the card was off screen or the tab was hidden) adds nothing.
  return mod(travel + (dt > 1 ? 0 : Math.max(0, dt)), LOOP);
}

/**
 * True when a new frame is due: `since` ms after the last frame. level is the back-off level
 * (see backoff): 0 draws each browser frame (the display rate), 1 draws the travel at
 * FPS_TRAVEL (FPS_PHONE on a phone) and a tilt or lift at FPS_MOVING, 2 stops the travel
 * (a still frame; a card that tilts or lifts still draws at FPS_MOVING).
 */
export function frameDue(since, moving, phone = false, level = 0) {
  if (level <= 0) return true;
  if (moving) return since >= 1000 / FPS_MOVING - 2;
  if (level >= 2) return false;
  return since >= 1000 / (phone ? FPS_PHONE : FPS_TRAVEL) - 2;
}

/** The page frame time (ms, smoothed) above which the worlds go to half rate (level 1). */
export const BACKOFF_MS = 50;
/** The page frame time (ms, smoothed) at level 1 above which the worlds stop (level 2). */
export const BACKOFF_STILL_MS = 100;
/**
 * The warm-up after a start or a step down: the measure counts after BACKOFF_WARMUP browser
 * frames or BACKOFF_WARMUP_MS ms, which comes first (a slow page has few frames).
 */
export const BACKOFF_WARMUP = 20;
export const BACKOFF_WARMUP_MS = 1000;
/**
 * Back off when the page is slow (a software GPU, a weak device): the worlds must not take
 * the frames of the rest of the page. s = { level, ema, n, w }; dt = the time between two
 * browser frames (ms). Level 1 comes above BACKOFF_MS, level 2 above BACKOFF_STILL_MS (at
 * level 1 the worlds draw less, so the frames that stay slow come from the rest of the page
 * or a very slow GPU). The level only goes down a step (0 -> 1 -> 2), never up again, so the
 * rate does not swing. Returns the level.
 */
export function backoff(s, dt) {
  if (!(dt > 0)) return s.level;
  s.n += 1;
  s.w = (s.w || 0) + dt;
  if (s.n <= BACKOFF_WARMUP && s.w < BACKOFF_WARMUP_MS) return s.level;
  s.ema = s.ema > 0 ? s.ema * 0.8 + dt * 0.2 : dt;
  if (s.level < 2 && s.ema > (s.level === 0 ? BACKOFF_MS : BACKOFF_STILL_MS)) {
    s.level += 1;
    s.ema = 0;
    s.n = 0;
    s.w = 0;
  }
  return s.level;
}

/**
 * The art window of the card in plate units: [x0, y0, x1, y1]. Inside the frame
 * (frame width f) and between the title band (bottom at top) and the footer band
 * (top at bottom).
 */
export function worldBox(f, top, bottom) {
  return [-1 + f, bottom, 1 - f, top];
}

/** The world size in art pixels for a box in plate units and a plate unit per CSS px. */
export function worldSize(box, unit) {
  const art = 2 * unit;
  return [
    Math.floor((box[2] - box[0]) / art),
    Math.floor((box[3] - box[1]) / art),
  ];
}
