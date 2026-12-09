// Pass 8: the GLSL of the card worlds (see src/lib/worlds.js for the logic).
// world(p, W, H) returns the color of art pixel p (whole numbers, origin at the
// left bottom of the art window) in a window of W x H art pixels.
// Colors: the card face (uWin) is the sky, so the face stays the main color of
// the window (pass 6 gate). Far layers are the face mixed a little toward the
// subject color (air perspective); the near marks are the subject (uSub) and
// second (uSec) colors, 3:1 or more on the face. Accent, signal and content
// tint the sky, the sun and the glints.
import { REPEAT, LAYERS } from "../lib/worlds.js";

export const WORLD_UNIFORMS = `uniform float uScene; uniform float uTime; uniform vec4 uWorld; uniform vec3 uSub; uniform vec3 uSec;
uniform vec2 uLay[${LAYERS}]; uniform vec2 uSteer; uniform float uFwd;`;

export const WORLD_GLSL = `
#define RP ${REPEAT.toFixed(1)}
// A hash of cell i that repeats every n cells (n * cell size = RP: a seamless loop).
float hh(float i, float k, float n){ return h21(vec2(mod(i, n), k), k * 0.173); }
// Value noise along x, with cells of s art px (s divides RP), that repeats every RP art px.
// Every pattern and every time cycle in this file repeats within RP art px and LOOP
// seconds, so the wrap of the travel (worlds.js) has no seam.
float vn(float x, float k, float s){
  float i = floor(x / s); float f = fract(x / s);
  return mix(hh(i, k, RP / s), hh(i + 1.0, k, RP / s), f * f * (3.0 - 2.0 * f));
}
vec3 fogc(float k){ return mix(uWin, uSub, k); }
// The sky: the face, a dithered haze of the accent at the top, a sun and slow clouds.
float YH;  // the horizon row of this scene (set in world())
float PAN; // the far layers pan as the track turns (art px, set in world())
vec2 SUN; // the sun (or planet) of this scene, in art px (set in sky())
vec3 sky(vec2 p, float W, float H, float sunX){
  vec3 c = uWin;
  float tb = bayer4(p);
  // A graded sky in 4 steps to the top (dither between the steps), and a thin haze
  // over the horizon: the window has its own air, apart from the card face.
  float y = (p.y - YH) / max(1.0, H - YH); // 0 at the horizon, 1 at the top
  float g = y * 4.0 - 1.0;                 // the step and the dither between steps
  float st = floor(g) + step(tb, fract(g));
  if (st >= 1.0) c = mix(uWin, uC0, 0.1 * min(st, 3.0) + 0.04);
  // The haze over the horizon: a solid band, then a dither row (the far air).
  if (p.y - YH < 2.0) c = fogc(0.16);
  else if (p.y - YH < 3.0 && tb < 0.5) c = fogc(0.16);
  // Each world has its own sky: Kumodesu a ringed planet high up, Murmel a small moon
  // over the racks under bands of cloud, saola a big low sun over the river.
  float sh = uScene < 0.5 ? 0.62 : uScene < 1.5 ? 0.7 : 0.2;
  float sr = uScene < 0.5 ? 5.5 : uScene < 1.5 ? 3.5 : 8.5;
  vec2 sc = vec2(floor(W * sunX - uSteer.x), floor(YH + (H - YH) * sh));
  SUN = sc;
  float d = length(p - sc);
  if (d < sr) c = mix(uWin, uC1, 0.42);
  else if (d < sr + 2.5 && tb < 0.34) c = mix(uWin, uC1, 0.2);
  if (uScene < 0.5 && abs(p.y - sc.y + (p.x - sc.x) * 0.25) < 0.6 && abs(p.x - sc.x) < sr * 2.0 && d > sr - 1.0)
    c = mix(uWin, uC1, 0.3); // the ring
  if (uScene > 0.5 && uScene < 1.5) {
    // Bands of cloud that drift at two speeds (two depths).
    float b1 = floor(YH + (H - YH) * 0.42);
    float b2 = floor(YH + (H - YH) * 0.86);
    if ((p.y == b1 && fract((p.x + (uLay[1].x + PAN)) / 64.0) < 0.6) || (p.y == b2 && fract((p.x + (uLay[0].x + PAN * 0.5)) / 128.0) < 0.5)) c = fogc(0.14);
  }
  if (uScene > 1.5) {
    // Birds: a small V that crosses the sky now and then (layer 2).
    float bx = p.x + (uLay[2].x + PAN);
    float bc = floor(bx / 128.0);
    if (hh(bc, 61.0, RP / 128.0) < 0.5) {
      vec2 bp = vec2(bc * 128.0 + 20.0 + floor(hh(bc, 62.0, RP / 128.0) * 80.0), floor(YH + (H - YH) * (0.45 + 0.35 * hh(bc, 63.0, RP / 128.0))));
      vec2 q = vec2(bx, p.y) - bp;
      float flap = step(0.5, fract(uTime * 2.0 + mod(bc, RP / 128.0) * 0.37));
      if (abs(q.x) <= 2.0 && q.y == (flap > 0.5 ? -1.0 : 1.0) * floor(abs(q.x) * 0.5)) c = fogc(0.5);
    }
  }
  // Clouds: one in most cells of 64 art px, three rows that narrow to the top.
  float X = p.x + (uLay[2].x + PAN);
  float sg = floor(X / 64.0);
  if (hh(sg, 3.0, RP / 64.0) < 0.7) {
    float lx = X - sg * 64.0;
    float cx = 12.0 + floor(hh(sg, 4.0, RP / 64.0) * 40.0);
    float cy = floor(YH + (H - YH) * (0.25 + 0.5 * hh(sg, 5.0, RP / 64.0)));
    float w = 7.0 + floor(hh(sg, 6.0, RP / 64.0) * 9.0);
    float dy = p.y - cy;
    if (dy >= 0.0 && dy < 3.0 && abs(lx - cx) < w - dy * 2.5 - step(1.5, dy))
      c = dy < 0.5 ? fogc(0.12) : mix(uWin, uGlareColor, 0.4);
  }
  return c;
}
// A ridge of hills: height in art px at layer x X.
float ridge(float X, float base, float amp, float s, float k){
  return floor(base + amp * vn(X, k, s) + amp * 0.35 * vn(X, k + 7.0, s * 0.25));
}
// Particles (the nearest layer): one mote in some cells of 16 x 10 art px; it bobs
// and now and then flashes.
vec4 mote(vec2 p, float t){
  float X = p.x + uLay[5].x;
  float Y = p.y + uLay[5].y;
  vec2 cl = vec2(floor(X / 16.0), floor(Y / 10.0));
  float id = mod(cl.x, RP / 16.0) + cl.y * 131.0;
  float h = hh(id, 9.0, 1e6);
  if (h > 0.2) return vec4(0.0);
  vec2 at = cl * vec2(16.0, 10.0) + vec2(floor(hh(id, 10.0, 1e6) * 15.0), floor(1.0 + hh(id, 11.0, 1e6) * 7.0 + 3.0 * abs(fract(t * 0.25 + h * 7.0) - 0.5)));
  if (floor(X) != at.x || floor(Y) != at.y) return vec4(0.0);
  return vec4(fract(h * 31.0 + t * 0.25) < 0.18 ? uGlareColor : uSec, 1.0);
}
// --- The 3D floor (pass 8, second draft): the camera travels forward over a floor in
// true perspective. Row d above the bottom of the floor... more exactly: row d below the
// horizon (d >= 1) shows world depth z = ZK / d; one art px there is XS / d world units
// across. Objects stand on the floor as crisp pixel sprites at whole-pixel scales, and
// the air fades them toward the face color in 4 steps (fog), so far things go quiet.
// Focal length 70 art px and a camera 1.4 units high: a normal lens (no fisheye).
#define ZK 98.0
#define XS 1.4
#define SLOT 4.0
#define NSLOT 8
vec2 PX;    // the art pixel being drawn (for the fog dither)
float CAMX; // the camera's side shift in world units (the steer): near things move more
// The fog step for depth z: 0 near, 1 = only the face (far).
// 6 even steps (no dither: far things stay solid shapes, only paler).
float fogStep(float z){ return min(1.0, floor(z / 8.0) * 0.2); }
vec3 fogged(vec3 c, float z){ return mix(c, uWin, fogStep(z)); }
// The track bends left and right as it runs on (periods 64 and 16 units divide RP).
// bendRel is the side shift at depth v, measured from the track under the camera.
float bend(float v){ return 1.3 * sin(v * 6.2831853 / 64.0) + 0.4 * sin(v * 6.2831853 / 16.0 + 2.0); }
float bendRel(float v){ return bend(v) - bend(uFwd + 1.5); }
// One sprite on the floor: world point (u, v) of its base, size in world units, height
// above the floor. Returns the sprite pixel (q) and the scale; q.x < 0 when the screen
// pixel p is not in the sprite box of w x h sprite px.
vec4 billboard(vec2 p, float cx, float yh, float u, float rel, float size, float lift, float w, float h){
  if (rel < 1.6 || rel > ZK) return vec4(-1.0);
  float d = ZK / rel;                     // screen rows below the horizon
  float ppu = d / XS;                     // screen px per world unit
  float sc = max(1.0, floor(size * ppu / w + 0.5)); // whole art px per sprite px
  vec2 base = vec2(floor(cx + (u - CAMX) * ppu - w * sc * 0.5), floor(yh - d + lift * ppu));
  vec2 q = floor((p - base) / sc);
  if (q.x < 0.0 || q.y < 0.0 || q.x >= w || q.y >= h) return vec4(-1.0);
  if (size * ppu < 2.0) return vec4(-1.0); // too far: nothing (no specks)
  return vec4(q, sc, d);
}

// Scene 0, Kumodesu: a journey through a landscape of floating modules. A path of light
// winds over the floor; it leads to the right module in each stretch, which glows in the
// subject color; the other modules stay quiet outlines.
float pathU(float v){ return 1.0 * sin(v * 6.2831853 / 64.0) + 0.4 * sin(v * 6.2831853 / 32.0 + 1.0); }
vec3 kumodesu(vec2 p, float W, float H, float t, float yh, float cx){
  vec3 c = sky(p, W, H, 0.8);
  if (p.y >= yh) {
    if (p.y < ridge(p.x + (uLay[1].x + PAN), yh + 3.0, H * 0.12, 32.0, 1.0)) c = fogc(0.14);
    // Far modules that float over the hills (layer 2): flat boxes in the haze.
    float X2 = p.x + (uLay[2].x + PAN);
    float c2 = floor(X2 / 32.0);
    if (hh(c2, 29.0, RP / 32.0) < 0.6) {
      float bx = c2 * 32.0 + 4.0 + floor(hh(c2, 30.0, RP / 32.0) * 22.0);
      float by = floor(yh + 6.0 + hh(c2, 31.0, RP / 32.0) * (H - yh) * 0.3 + 1.5 * abs(fract(t * 0.25 + hh(c2, 32.0, RP / 32.0)) - 0.5));
      vec2 q = vec2(X2 - bx, p.y - by);
      if (q.x >= 0.0 && q.x < 6.0 && q.y >= 0.0 && q.y < 3.0) c = (q.y == 2.0 || q.x == 0.0 || q.x == 5.0) ? fogc(0.3) : fogc(0.18);
    }
    return c;
  }
  float d = yh - p.y;
  float z = ZK / d;
  float u = (p.x - cx) * XS / d + CAMX;
  float v = z + uFwd;
  // The floor: a quiet grid; lines 1 art px wide.
  vec3 fl = uWin;
  // Grid lines exactly 1 art px wide: a line where the cell changes to the next pixel.
  float zn = ZK / (d + 1.0) + uFwd;
  float un = (p.x + 1.0 - cx) * XS / d + CAMX;
  float ud = (p.x - cx) * XS / (d + 1.0) + CAMX; // the same column one row nearer
  bool row = floor(v / 2.0) != floor(zn / 2.0) && z < 8.0;
  // joined steps; only steep lines (a shallow one far out would read as a stripe)
  bool col = (floor(u) != floor(un) || floor(u) != floor(ud)) && z < 9.0 && abs(p.x - cx) * XS / (d * d) < 0.45;
  if (row || col) fl = z < 14.0 ? uSub : fogc(0.36);
  // The path of light: tiles along a winding line; a pulse runs ahead of the camera.
  float pu = abs(u - pathU(v));
  if (pu < 0.24) {
    fl = mod(floor(v * 2.0), 2.0) < 1.0 ? uSec : mix(uSec, uWin, 0.35);
    // The phase first (exact in float), then the depth: no seam at the wrap.
    if (fract((z + mod(uFwd - t * 9.0, 32.0)) / 32.0) < 0.03) fl = uGlareColor;
  }
  c = fogged(z > 26.0 ? (fl == uWin ? fogc(0.08) : fl) : fl, z);
  return c;
}
// A module as a solid box (8 x 7 sprite px): a front face, a lit top face and a shaded
// side face, both slanted 1 px per row (simple extrusion). Returns -1 outside the box.
vec3 moduleBox(vec2 q, bool pick, vec3 bg){
  vec3 col = vec3(-1.0);
  if (q.x <= 5.0 && q.y <= 4.0) {
    bool edge = q.x < 0.5 || q.x > 4.5 || q.y < 0.5 || q.y > 3.5;
    col = pick ? uSub : uWin;
    if (edge) col = pick ? uSub : fogc(0.6);
    if (!edge && q.y == 2.0 && q.x > 1.5 && q.x < 3.5) col = pick ? uWin : fogc(0.4); // a port
    if (q.x == 5.0) col = vec3(-1.0);
  }
  float k = q.y - 4.0; // rows above the front face: the top
  if (k >= 1.0 && k <= 2.0 && q.x >= k && q.x <= 4.0 + k) col = pick ? mix(uSub, uWin, 0.4) : fogc(0.22);
  float sx = q.x - 4.0; // columns right of the front face: the side
  if (sx >= 1.0 && sx <= 2.0 && q.y >= sx && q.y <= 3.0 + sx) col = pick ? uSec : fogc(0.45);
  return col;
}
vec3 kumodesuObjects(vec2 p, vec3 c, float yh, float cx, float t){
  // Floating modules: a few per slot of world units, far to near.
  float s0 = floor(uFwd / SLOT);
  for (int i = NSLOT; i >= 0; i--) {
    float sg = s0 + float(i);
    float vo = sg * SLOT + 1.0 + floor(hh(sg, 21.0, RP / SLOT) * 2.0);
    float rel = vo - uFwd;
    // Often the slot holds the right module: it hovers right above the path, solid and lit.
    bool pick = hh(sg, 23.0, RP / SLOT) < 0.45;
    float side = hh(sg, 22.0, RP / SLOT) < 0.5 ? -1.0 : 1.0;
    float u = pick ? pathU(vo) : side * (1.3 + hh(sg, 24.0, RP / SLOT) * 1.6);
    // A quiet tower of 1 to 3 modules on the other side, farther out: the land is full of them.
    {
      float u2 = -side * (2.2 + hh(sg, 27.0, RP / SLOT) * 2.4);
      float l2 = 0.4 + hh(sg, 28.0, RP / SLOT) * 0.6;
      float n2 = 1.0 + floor(hh(sg, 33.0, RP / SLOT) * 3.0);
      vec4 sh2 = billboard(p, cx, yh, u2, rel + 1.5, 0.9, 0.0, 8.0, 1.0);
      if (sh2.x >= 1.0 && sh2.x <= 6.0) c = fogged(fogc(0.4), rel + 1.5);
      vec4 b2 = billboard(p, cx, yh, u2, rel + 1.5, 0.9, l2, 8.0, 5.0 * n2 + 2.0);
      if (b2.x >= 0.0) {
        // Stacked boxes: the front faces repeat every 5 rows; the top only on the last one.
        float qy = b2.y < 5.0 * n2 ? mod(b2.y, 5.0) : b2.y - 5.0 * (n2 - 1.0);
        vec3 col = moduleBox(vec2(b2.x, qy), false, c);
        if (col.x >= 0.0) c = fogged(col, rel + 1.5);
      }
    }
    float lift = 0.6 + hh(sg, 25.0, RP / SLOT) * 0.7 + 0.1 * abs(fract(t * 0.5 + hh(sg, 26.0, RP / SLOT)) - 0.5);
    // Its shadow on the floor, under the module.
    vec4 sh = billboard(p, cx, yh, u, rel, 0.9, 0.0, 8.0, 1.0);
    if (sh.x >= 1.0 && sh.x <= 6.0) c = fogged(fogc(0.5), rel);
    vec4 b = billboard(p, cx, yh, u, rel, 0.9, lift, 8.0, 8.0);
    if (b.x < 0.0) continue;
    vec2 q = b.xy;
    vec3 col = moduleBox(q, pick, c);
    if (pick && q.y == 7.0 && q.x >= 2.0 && q.x <= 5.0) col = uGlareColor; // a glow over the right one
    if (col.x >= 0.0) c = fogged(col, rel);
  }
  return c;
}

// Scene 1, Murmel: three conveyor lanes run to the horizon; small agents walk the lanes,
// each with a glowing card held up; the lanes move the cards on toward the far end.
vec3 murmel(vec2 p, float W, float H, float t, float yh, float cx){
  vec3 c = sky(p, W, H, 0.22);
  if (p.y >= yh) {
    // The board in the distance: columns of stacked cards.
    float X1 = p.x + (uLay[1].x + PAN);
    float s1 = floor(X1 / 16.0);
    float lx1 = X1 - s1 * 16.0;
    float top1 = yh + 2.0 + floor(hh(s1, 31.0, RP / 16.0) * H * 0.18);
    if (lx1 >= 3.0 && lx1 < 13.0 && p.y < top1) c = mod(p.y - yh, 3.0) < 2.0 ? fogc(0.16) : uWin;
    return c;
  }
  float d = yh - p.y;
  float z = ZK / d;
  float v = z + uFwd;
  float u = (p.x - cx) * XS / d + CAMX - bendRel(v); // along the bending track
  float lw = XS / d;
  vec3 fl = uWin;
  float lane = floor((u + 2.1) / 1.4); // lanes 0, 1, 2 at u = -1.4, 0, 1.4
  float lu = u + 2.1 - lane * 1.4;     // 0..1.4 inside a lane cell
  if (lane >= 0.0 && lane <= 2.0) {
    if (lu > 0.2 && lu < 1.2) {
      // The belt, with chevrons that move toward the horizon.
      fl = fogc(0.34);
      float cv = fract(z + mod(uFwd - t * 1.5, 1.0) - abs(lu - 0.7) * 0.8);
      if (cv < 0.2) fl = uSub;
    }
    if (abs(lu - 0.2) < lw || abs(lu - 1.2) < lw) fl = uSub;
  }
  return fogged(z > 26.0 ? (fl == uWin ? fogc(0.08) : fl) : fl, z);
}
vec3 murmelObjects(vec2 p, vec3 c, float yh, float cx, float t){
  // Racks on both sides of the lanes: shelves of cards, some lit (work in progress).
  float r0 = floor(uFwd / SLOT);
  for (int i = NSLOT; i >= 0; i--) {
    float sg = r0 + float(i);
    for (int k = 0; k < 2; k++) {
      float key = sg * 2.0 + float(k);
      float vo = sg * SLOT + 1.0;
      float u = (float(k) * 2.0 - 1.0) * 2.9 + bendRel(vo);
      vec4 b = billboard(p, cx, yh, u, vo - uFwd, 1.4, 0.0, 9.0, 13.0);
      if (b.x < 0.0) continue;
      vec2 q = b.xy;
      vec3 col = vec3(-1.0);
      // Racks of 2 or 3 shelves (the skyline of the lanes is not one flat wall).
      float top = hh(key, 45.0, RP / SLOT * 2.0) < 0.4 ? 8.0 : 12.0;
      if (q.y > top) continue;
      // The side of the rack that faces the lanes: 2 sprite px, it narrows to the top.
      float sx = k == 0 ? q.x - 7.0 : 1.0 - q.x;          // 0..1 on the side face
      if (sx >= 0.0) {
        if (q.y < top + 0.5 - sx) col = mod(q.y, 4.0) < 0.5 ? fogc(0.9) : fogc(0.5);
        if (col.x >= 0.0) c = fogged(col, vo - uFwd);
        continue;
      }
      if (k == 1) q.x -= 2.0;
      // The frame of the rack in steps below the accent (lit posts, shelves in shade): near
      // the camera a rack is large, and the face must stay the most common color of the
      // window (contrast gate).
      if (q.x < 0.5 || q.x > 5.5) col = fogc(0.8);                   // the posts
      else if (mod(q.y, 4.0) < 0.5) col = fogc(0.65);                // the shelves
      else if (q.y < top + 0.5 && mod(q.y, 4.0) > 1.5 && q.x > 0.5 && q.x < 5.5 && mod(q.x, 2.0) > 0.5) {
        float lit = hh(mod(key, RP / SLOT * 2.0) * 9.0 + floor(q.y / 4.0) * 3.0 + q.x, 44.0, 1e6);
        col = lit < 0.3 ? uSec : fogc(0.45);                         // the cards on a shelf
        if (lit < 0.08 && fract(t * 0.5 + lit * 9.0) < 0.5) col = uGlareColor;
      }
      if (col.x >= 0.0) c = fogged(col, vo - uFwd);
    }
  }
  // The agents walk with the belt: their slots move forward at 1.5 units per second.
  float belt = mod(t * 1.5, SLOT);
  float s0 = floor((uFwd - belt) / SLOT);
  for (int i = NSLOT; i >= 0; i--) {
    float sg = s0 + float(i);
    for (int l = 0; l < 3; l++) {
      float key = sg * 3.0 + float(l);
      if (hh(key, 41.0, RP / SLOT * 3.0) > 0.6) continue;
      float vo = sg * SLOT + belt + floor(hh(key, 42.0, RP / SLOT * 3.0) * 2.0);
      float rel = vo - uFwd;
      vec4 sh = billboard(p, cx, yh, float(l) * 1.4 - 1.3 + bendRel(vo), rel, 0.6, 0.0, 5.0, 1.0);
      if (sh.x >= 0.0 && sh.x <= 3.0) c = fogged(fogc(0.62), rel); // the shadow on the belt
      vec4 b = billboard(p, cx, yh, float(l) * 1.4 - 1.4 + bendRel(vo), rel, 0.6, 0.0, 5.0, 9.0);
      if (b.x < 0.0) continue;
      vec2 q = b.xy;
      float step2 = mod(floor(t * 6.0 + key), 2.0);
      vec3 col = vec3(-1.0);
      // The agent: legs (2 frames), a body, a head; arms up to the card.
      if (q.y < 1.0) col = (step2 < 0.5 ? (q.x == 1.0 || q.x == 3.0) : q.x == 2.0) ? uSec : col;
      else if (q.y < 3.0) col = q.x == 2.0 ? uSec : col;
      else if (q.y < 4.0) col = q.x >= 1.0 && q.x <= 3.0 ? uSec : col;
      else if (q.y < 5.0) col = q.x == 2.0 ? uSub : (q.x == 1.0 || q.x == 3.0) ? uSec : col;
      else {
        // The glowing card: a border and a lit face.
        bool edge = q.x < 0.5 || q.x > 3.5 || q.y < 5.5 || q.y > 7.5;
        bool done = hh(key, 43.0, RP / SLOT * 3.0) < 0.5;
        col = edge ? uSub : done ? uSub : uSec;
        if (!edge && q.y == 7.0 && q.x == 2.0) col = uGlareColor; // the glow
      }
      if (col.x >= 0.0) c = fogged(col, rel);
    }
  }
  return c;
}

// Scene 2, saola: a river runs to the horizon between pine banks. Far away, rough sound
// shapes (jagged bars) float on it; as they come near they turn into smooth, ordered forms
// (rounded bars in one line).
vec3 saola(vec2 p, float W, float H, float t, float yh, float cx){
  vec3 c = sky(p, W, H, 0.52);
  if (p.y >= yh) {
    float X1 = p.x + (uLay[1].x + PAN);
    float pk = abs(fract(X1 / 32.0) - 0.5) * 2.0;
    if (p.y < floor(yh + 2.0 + (1.0 - pk) * H * 0.16 * (0.6 + 0.4 * hh(floor(X1 / 32.0), 51.0, RP / 32.0)))) c = fogc(0.14);
    if (p.y < ridge(p.x + (uLay[2].x + PAN), yh + 1.0, H * 0.06, 16.0, 52.0)) c = fogc(0.24);
    return c;
  }
  float d = yh - p.y;
  float z = ZK / d;
  float v = z + uFwd;
  float u = (p.x - cx) * XS / d + CAMX - bendRel(v); // along the bending river
  float lw = XS / d;
  vec3 fl = uWin; // the banks
  if (abs(u) < 1.2) {
    // The water flows toward the camera: thin light lines that come near.
    fl = mix(uWin, uC0, 0.22);
    if (fract((v + t * 2.0) / 4.0) * 4.0 < z * z / ZK * 0.8 && h21(vec2(mod(floor((v + t * 2.0) / 4.0), RP / 4.0), floor(u)), 5.4) < 0.5) fl = mix(uWin, uGlareColor, 0.6);
    // The low sun lies on the water: a broken column of light under it.
    if (abs(p.x - SUN.x) < 1.0 + d * 0.12 && h21(vec2(floor(p.y), mod(floor((t + v) * 2.0), 64.0)), 6.1) < 0.5) fl = mix(uWin, uC1, 0.35);
    if (abs(abs(u) - 1.2) < lw * 1.5) fl = uSub;
  } else {
    // Reeds along the water: short upright strokes in cells of 0.5 units.
    float ru = abs(u) - 1.2;
    if (ru > 0.0 && ru < 0.5 && z < 14.0) {
      float rc = mod(floor(v * 2.0), RP * 2.0);
      float rh = h21(vec2(rc, sign(u)), 6.7);
      float rx = (p.x - cx) - (sign(u) * (1.25 + rh * 0.2) + bendRel(v) - CAMX) * d / XS;
      if (rh < 0.5 && abs(rx) < 0.5) fl = uSub;
    }
    // The banks: tufts of grass, 1 art px marks in cells of 1 x 0.5 units (more near).
    vec2 gc = vec2(floor(u * 2.0), mod(floor(v * 2.0), RP * 2.0));
    float zn = ZK / (d + 1.0) + uFwd;
    if (floor(v * 2.0) != floor(zn * 2.0) && h21(gc, 5.5) < 0.12 && z < 24.0) fl = z < 14.0 ? uSub : fogc(0.32);
  }
  return fogged(z > 26.0 ? (fl == uWin ? fogc(0.08) : fl) : fl, z);
}
vec3 saolaObjects(vec2 p, vec3 c, float yh, float cx, float t){
  float s0 = floor(uFwd / SLOT);
  // Pines on both banks.
  for (int i = NSLOT; i >= 0; i--) {
    float sg = s0 + float(i);
    for (int k = 0; k < 4; k++) {
      float key = sg * 4.0 + float(k);
      float vo = sg * SLOT + floor(hh(key, 56.0, RP / SLOT * 4.0) * 3.0);
      float u = (mod(float(k), 2.0) * 2.0 - 1.0) * (1.6 + float(k / 2) * 1.6 + hh(key, 57.0, RP / SLOT * 4.0) * 1.4) + bendRel(vo);
      vec4 sh = billboard(p, cx, yh, u + 0.25, vo - uFwd, 0.7, 0.0, 5.0, 1.0);
      if (sh.x >= 1.0 && sh.x <= 4.0) c = fogged(fogc(0.4), vo - uFwd); // the shadow
      vec4 b = billboard(p, cx, yh, u, vo - uFwd, 0.7, 0.0, 5.0, 8.0);
      if (b.x < 0.0) continue;
      vec2 q = b.xy;
      if (abs(q.x - 2.0) <= floor((8.0 - q.y) * 0.34) && q.y >= 1.0) c = fogged(uSub, vo - uFwd);
      else if (q.x == 2.0 && q.y < 1.0) c = fogged(uSec, vo - uFwd);
    }
  }
  // The sound shapes ride the river toward the camera (flow 2 units per second).
  float flow = mod(t * 2.0, SLOT);
  float f0 = floor((uFwd + flow) / SLOT);
  for (int i = NSLOT; i >= 0; i--) {
    float sg = f0 + float(i);
    float vo = sg * SLOT - flow + 2.0;
    float rel = vo - uFwd;
    // Rough far away, smooth near: r = 1 rough, 0 smooth.
    float r = clamp((rel - 6.0) / 16.0, 0.0, 1.0);
    float u = mix(0.0, hh(sg, 58.0, RP / SLOT) * 1.6 - 0.8, r) + bendRel(vo); // near: in one line
    vec4 b = billboard(p, cx, yh, u, rel, 1.15, 0.1, 9.0, 7.0);
    if (b.x < 0.0) continue;
    vec2 q = b.xy;
    // Column height: jagged (random) when rough, a rounded bar when smooth.
    float jag = 1.0 + floor(hh(mod(sg, RP / SLOT) * 9.0 + q.x, 59.0, 1e6) * 6.0);
    float cap = floor(1.5 + 5.0 * sin(3.14159 * (q.x + 0.5) / 9.0)); // an even arch of bars
    float hgt = floor(mix(cap, jag, r) + 0.5);
    float mid = 3.0;
    bool on = abs(q.y - mid) <= hgt * 0.5 && mod(q.x, 2.0) < 1.0;
    if (on) c = fogged(r > 0.5 ? uSec : uSub, rel);
  }
  return c;
}

vec3 world(vec2 p, float W, float H){
  float t = uTime;
  // Each world has its own camera: Kumodesu looks down on a wide land (high horizon),
  // Murmel stands low in the lanes, saola floats on the river.
  float hz = uScene < 0.5 ? 0.6 : uScene < 1.5 ? 0.5 : 0.56;
  float yh = floor(H * hz + 0.8 * sin(t * 6.2831853 / 8.0) + 0.5) + uLay[3].y; // the horizon (the steer lifts it a little)
  YH = yh;
  float cx = floor(W * 0.5);
  PX = p;
  // When the track ahead turns, the hills and the sky pan the other way (a real turn).
  PAN = floor((uScene < 0.5 ? pathU(uFwd + 1.5) * 3.0 : bend(uFwd + 1.5)) * 6.0);
  // The steer moves the camera to the side; a slow sway (16 s) and bob (8 s) keep it alive.
  CAMX = uSteer.x * 0.3 + 0.18 * sin(t * 6.2831853 / 16.0);
  vec3 c;
  if (uScene < 0.5) { c = kumodesu(p, W, H, t, yh, cx); c = kumodesuObjects(p, c, yh, cx, t); }
  else if (uScene < 1.5) { c = murmel(p, W, H, t, yh, cx); c = murmelObjects(p, c, yh, cx, t); }
  else { c = saola(p, W, H, t, yh, cx); c = saolaObjects(p, c, yh, cx, t); }
  vec4 m = mote(p, t);
  if (m.a > 0.5) c = m.rgb;
  return c;
}
`;
