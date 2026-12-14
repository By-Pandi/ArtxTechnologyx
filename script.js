/* Art ∩ Tech: the code of the page.
   Order: the shader of the background, the drawings are added to the page, the background and glass,
   the popup of each card, and the intro of the first visit. */

const BACKGROUND_SHADER = `
const vec3 COLOR1 = vec3(0.62, 0.92, 0.78); // pastel mint
const vec3 COLOR2 = vec3(0.68, 0.52, 1.00); // lighter violet
const vec3 COLOR3 = vec3(1.00, 0.38, 0.76); // pink
const vec3 COLOR4 = vec3(0.92, 0.86, 1.00); // pale lilac

const float ZOOM  = 0.6;
const float FREQ  = 1.0;
const float WARP  = 0.5;
const float WAVES = 2.3;
const vec2  DRIFT = vec2(0.4, 0.1);

vec3 ramp(float h) {
  h = fract(h) * 4.0;
  vec3 c = mix(COLOR1, COLOR2, smoothstep(0.0, 1.0, h));
  c = mix(c, COLOR3, smoothstep(1.0, 2.0, h));
  c = mix(c, COLOR4, smoothstep(2.0, 3.0, h));
  c = mix(c, COLOR1, smoothstep(3.0, 4.0, h));
  return c;
}

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
  vec2 uv = fragCoord / iResolution.xy;
  uv.x *= iResolution.x / iResolution.y;
  float t = (iTime + gTimeShift) * 0.25;
  vec2 p = uv * ZOOM + DRIFT * t;
  for (float i = 1.0; i < 4.0; i++) {
    p.x += WARP / i * sin(i * WAVES * p.y + t * 2.0 + i);
    p.y += WARP / i * cos(i * WAVES * p.x + t * 1.7 + i * 2.0);
  }
  float phase = (p.x * 0.8 + p.y * 0.6) * FREQ;
  fragColor = vec4(ramp(phase), 1.0);
}
`;

/* ---------- put the drawings into the page (they live in drawings.js) ---------- */
document.querySelectorAll("[data-drawing]").forEach(el => { el.innerHTML = DRAWINGS[el.dataset.drawing]; });
(function () {
  const intro = document.getElementById("intro");
  if (intro) {
    intro.insertAdjacentHTML("afterbegin", DRAWINGS["doodle"]);
    intro.style.background = "transparent";   // the white page is part of the doodle, with the hole in it
  }
})();

/* ---------- background runner ---------- */
let introOpen = false;   // true while the first-visit intro is on screen
const SPEED = 0.34;
const QUALITY = 1.0;

const VERT = `#version 300 es
in vec2 p;
void main(){ gl_Position = vec4(p, 0.0, 1.0); }
`;
const HEADER = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 iResolution;
uniform float iTime;
uniform float iTimeDelta;
uniform int iFrame;
uniform vec4 iMouse;
uniform vec4 iDate;
out vec4 shadertoyOut;
float gTimeShift = 0.0;
`;
// Liquid glass: the middle of each card is clear (the same background), and all
// the bending happens in a thin band near the rim, like the thick edge of a glass
// slab. Light catches the top-left rim, a soft shade sits on the bottom-right.
const FOOT = `
uniform vec4 uRects[32];
uniform int uCount;
uniform float uRadius;   // corner radius in canvas pixels
uniform float uScale;    // canvas pixels per CSS pixel
uniform float uCardFade; // 1 = cards show their glass, 0 = gone (while a popup is open)
uniform int uDialogIdx;  // which rectangle is the popup (it never fades), -1 if none

// ---- liquid glass knobs (sizes are in CSS pixels) ----
const float BEVEL = 26.0;        // width of the bent band at the rim
const float BEND = 22.0;         // how strongly the rim bends the background
const float DISPERSION = 0.30;   // rainbow split at the rim, 0 = none
const float HAIRLINE = 0.10;     // faint light all around the very edge, 0 = none
const float HAIRLINE_WIDTH = 1.2; // thickness of the white edge in CSS pixels (it was 2.5)
const float HIGHLIGHT = 0.50;    // light on the top-left rim
const float SHADOW = 0.14;       // soft shade on the bottom-right rim
const float TIME_OFFSET = 0.5;   // glass is a beat behind the background (seconds), 0 = same time
const float GLINT = 0.0;         // the automatic light sweep: 0 = off (try 0.22 to bring it back)
const float GLINT_EVERY = 7.0;   // seconds between sweeps for one crystal
const float GLINT_WIDTH = 0.14;  // how wide the light streak is

float hash(float n) { return fract(sin(n * 91.3458) * 47453.5453); }

void main(){
  vec2 fc = gl_FragCoord.xy;
  bool inside = false;
  float depth = 0.0;
  vec2 n = vec2(0.0);
  vec2 localIn = vec2(0.0);
  vec2 localPx = vec2(0.0);
  vec2 rsize = vec2(1.0);
  float cover = 1.0;   // 1 = fully glass, fades to 0 across the edge pixel
  int which = 0;

  for (int i = 0; i < 32; i++) {
    if (i >= uCount) break;
    vec4 r = uRects[i];
    vec2 hs = r.zw * 0.5;
    vec2 pc = fc - (r.xy + hs);
    float rad = min(uRadius, min(hs.x, hs.y));
    vec2 q = abs(pc) - (hs - rad);
    float sd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - rad;   // negative inside
    if (sd < 0.5) {                                  // half a pixel past the edge, for smoothing
      inside = true;
      depth = max(-sd, 0.0);
      cover = clamp(0.5 - sd, 0.0, 1.0) * (i == uDialogIdx ? 1.0 : uCardFade);   // smooth edge, and fades with the card
      which = i;
      localIn = (fc - r.xy) / r.zw;
      localPx = fc - r.xy;
      rsize = r.zw;
      vec2 g = sign(pc) * max(q, 0.0);
      if (length(g) > 0.0) n = normalize(g);                 // rounded corner
      else if (q.x > q.y) n = vec2(sign(pc.x), 0.0);         // left / right side
      else n = vec2(0.0, sign(pc.y));                        // top / bottom side
    }
  }

  if (inside && cover < 0.003) inside = false;   // a faded-out card shows only the plain background

  vec4 a = vec4(0.0);
  vec4 b = vec4(0.0);
  vec4 c2 = vec4(0.0);

  if (!inside) {
    gTimeShift = 0.0;
    mainImage(a, fc);
    shadertoyOut = vec4(a.rgb, 1.0);
    return;
  }

  // 1) bending: only inside the rim band, strongest right at the edge
  float t = clamp(depth / (BEVEL * uScale), 0.0, 1.0);   // 0 at the edge, 1 deep inside
  float bend = (1.0 - t) * (1.0 - t);
  vec2 off = n * bend * BEND * uScale;

  gTimeShift = TIME_OFFSET;
  mainImage(a, fc + off * (1.0 + DISPERSION));
  mainImage(b, fc + off);
  mainImage(c2, fc + off * (1.0 - DISPERSION));
  vec3 col = vec3(a.r, b.g, c2.b);

  // 2) light and shade on the rim (no outline, just shading)
  vec2 L = normalize(vec2(-1.0, 1.0));            // light comes from the top-left
  float facing = dot(n, L);
  float hair = 1.0 - smoothstep(0.0, HAIRLINE_WIDTH * uScale, depth);
  float soft = pow(1.0 - t, 3.0);
  float hi = hair * (HAIRLINE + HIGHLIGHT * max(facing, 0.0)) + soft * 0.4 * HIGHLIGHT * max(facing, 0.0);
  float sh = soft * SHADOW * max(-facing, 0.0);
  col = col * (1.0 - sh) + hi + 0.02;

  // 3) occasional glint: a soft diagonal streak, staggered per crystal
  float period = GLINT_EVERY + hash(float(which)) * 5.0;
  float offset = hash(float(which) + 7.0) * period;
  float ph = fract((iTime + offset) / period);
  float sweep = (ph - 0.1) / 0.35;
  if (sweep > 0.0 && sweep < 1.0) {
    // 45 degree band that travels from the top-left corner to the bottom-right corner
    float along = (localPx.x + (rsize.y - localPx.y)) / (rsize.x + rsize.y);   // 0 at top-left, 1 at bottom-right
    float pos = sweep * 1.5 - 0.25;
    float dpos = along - pos;
    float streak = exp(-dpos * dpos / (GLINT_WIDTH * GLINT_WIDTH * 0.35));
    col += streak * sin(sweep * 3.14159) * GLINT;
  }

  // smooth the edge: blend glass with the plain background on the last pixel
  if (cover < 1.0) {
    gTimeShift = 0.0;
    mainImage(a, fc);
    col = mix(a.rgb, col, cover);
  }
  shadertoyOut = vec4(col, 1.0);
}
`;

const canvas = document.getElementById("bg");
const gl = canvas.getContext("webgl2");

if (gl) {
  function sh(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
    return s;
  }
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, HEADER + BACKGROUND_SHADER + FOOT));
  gl.bindAttribLocation(prog, 0, "p");
  gl.linkProgram(prog);
  gl.useProgram(prog);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const u = n => gl.getUniformLocation(prog, n);
  const uRes = u("iResolution"), uTime = u("iTime"), uDelta = u("iTimeDelta"),
        uFrame = u("iFrame"), uMouse = u("iMouse"), uDate = u("iDate");
  const uRectsLoc = u("uRects[0]"), uCountLoc = u("uCount"),
        uRadiusLoc = u("uRadius"), uScaleLoc = u("uScale"),
        uFadeLoc = u("uCardFade"), uDialogLoc = u("uDialogIdx");
  let cardFade = 1;   // eases to 0 while a popup is open

  // tell the shader where each crystal (and the open popup) is on screen
  const MAXR = 32;
  const rectData = new Float32Array(MAXR * 4);
  function updateRects() {
    const cw = canvas.clientWidth || innerWidth, ch = canvas.clientHeight || innerHeight;
    const k = canvas.width / cw;           // canvas pixels per CSS pixel
    const els = Array.from(document.querySelectorAll(".card"));
    if (popup.open) els.push(popup);     // last one wins where rectangles overlap
    let n = 0, dialogIdx = -1;
    for (const el of els) {
      if (n >= MAXR) break;
      const b = el.getBoundingClientRect();
      if (b.bottom < 0 || b.top > ch || b.right < 0 || b.left > cw) continue;
      rectData[n * 4]     = b.left * k;
      rectData[n * 4 + 1] = (ch - b.bottom) * k;
      rectData[n * 4 + 2] = b.width * k;
      rectData[n * 4 + 3] = b.height * k;
      if (el === popup) dialogIdx = n;
      n++;
    }
    gl.uniform4fv(uRectsLoc, rectData);
    gl.uniform1i(uCountLoc, n);
    gl.uniform1i(uDialogLoc, dialogIdx);
    gl.uniform1f(uFadeLoc, cardFade);
    const radiusCss = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--radius")) || 0;
    gl.uniform1f(uRadiusLoc, radiusCss * k);
    gl.uniform1f(uScaleLoc, k);
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5) * QUALITY;
    canvas.width = Math.max(1, Math.floor((canvas.clientWidth || innerWidth) * dpr));
    canvas.height = Math.max(1, Math.floor((canvas.clientHeight || innerHeight) * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  addEventListener("resize", resize);
  resize();
  new ResizeObserver(resize).observe(canvas);   // also when the scrollbar appears or disappears

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let t = still ? 5 : 0, last = 0, n = 0;
  function frame(ms) {
    const dt = Math.min((ms - last) / 1000, 0.1);
    last = ms;
    if (!still) t += dt * SPEED;
    const d = new Date();
    gl.uniform3f(uRes, canvas.width, canvas.height, 1);
    gl.uniform1f(uTime, t);
    gl.uniform1f(uDelta, dt);
    gl.uniform1i(uFrame, n++);
    gl.uniform4f(uMouse, 0, 0, 0, 0);
    gl.uniform4f(uDate, d.getFullYear(), d.getMonth(), d.getDate(),
      d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds());
    cardFade = still ? ((popup.open || introOpen) ? 0 : 1) : cardFade + (((popup.open || introOpen) ? 0 : 1) - cardFade) * Math.min(1, dt * 9);
    updateRects();
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (still) {
    // no animation: just redraw when something moves
    requestAnimationFrame(frame);
    addEventListener("scroll", () => requestAnimationFrame(frame), { passive: true });
    addEventListener("resize", () => requestAnimationFrame(frame));
    addEventListener("glassredraw", () => requestAnimationFrame(frame));
  }
}

/* ---------- popup ---------- */
const popup = document.getElementById("popup");
const popFigure = document.getElementById("popFigure");
const popTitle = document.getElementById("popTitle");
const popText = document.getElementById("popText");
const popTech = document.getElementById("popTech");
const popEq = document.getElementById("popEq");
const popEqNote = document.getElementById("popEqNote");
const popEq2 = document.getElementById("popEq2");
let lastCard = null;

document.querySelectorAll(".card").forEach(card => {
  card.addEventListener("click", () => {
    lastCard = card;
    const figure = card.querySelector(".figure");
    popFigure.className = "big";
    const clone = figure.querySelector("svg").cloneNode(true);
    clone.removeAttribute("preserveAspectRatio");   // popup shows the whole drawing, not cropped
    popFigure.replaceChildren(clone);
    popTitle.textContent = card.dataset.popupTitle || card.dataset.title;
    const tech = card.dataset.tech || "", eq = card.dataset.eq || "";
    popTech.textContent = tech;  popTech.hidden = !tech;
    const eqNote = card.dataset.eqNote || "";
    popEqNote.textContent = eqNote;  popEqNote.hidden = !eqNote;
    const eq2 = card.dataset.eq2 || "";
    popEq2.textContent = eq2;        popEq2.hidden = !eq2;
    popEq.textContent = eq;      popEq.hidden = !eq;
    const body = card.dataset.text || "";
    popText.textContent = body;
    popText.hidden = !body;
    popup.showModal();
    document.body.classList.add("popup-open");
    window.dispatchEvent(new Event("glassredraw"));   // makes the still (reduced motion) mode redraw
  });
});

document.getElementById("close").onclick = () => popup.close();
// click outside the glass closes it
popup.addEventListener("click", e => { if (e.target === popup) popup.close(); });
popup.addEventListener("close", () => {
  document.body.classList.remove("popup-open");
  window.dispatchEvent(new Event("glassredraw"));
  if (lastCard) lastCard.focus();
});

/* ---------- intro (first visit) ---------- */
(function () {
  const intro = document.getElementById("intro");
  if (!intro) return;
  if (document.documentElement.classList.contains("intro-skip")) { intro.remove(); return; }

  // the questions, one per click. After the last one, the next click opens the page.
  const QUESTIONS = ["How does it look\nwhen art and\ntechnology meet?", "Who transforms\nwhom?", "Is it a real\nsynergy or a\nbrief graze?"];

  const q = document.getElementById("intro-q");
  const hint = document.getElementById("intro-hint");
  const centerEl = document.getElementById("intro-center");
  const page = document.querySelectorAll("header, main");
  let step = 0, timer = null, done = false;

  introOpen = true;
  document.body.style.overflow = "hidden";
  page.forEach(el => el.setAttribute("inert", ""));
  intro.focus({ preventScroll: true });

  // put the question in the middle of the hole (or under the picture on a tall phone screen)
  function place() {
    if (innerWidth < innerHeight * 0.9) {
      q.style.left = "50%"; q.style.top = "auto"; q.style.bottom = "12%"; q.style.transform = "translateX(-50%)";
    } else {
      const r = centerEl.getBoundingClientRect();
      q.style.left = (r.left + r.width / 2) + "px"; q.style.top = (r.top + r.height / 2) + "px";
      q.style.bottom = "auto"; q.style.transform = "translate(-50%, -50%)";
    }
  }
  place();
  addEventListener("resize", place);

  function show(text) {
    clearTimeout(timer);
    q.classList.remove("on");
    timer = setTimeout(() => { q.textContent = text; q.classList.add("on"); }, 250);
  }

  function finish() {
    if (done) return;
    done = true;
    try { localStorage.setItem("artxtech-intro-seen", "1"); } catch (e) {}
    clearTimeout(timer);
    introOpen = false;
    intro.classList.add("leaving");
    document.body.classList.remove("intro-open");
    document.body.style.overflow = "";
    page.forEach(el => el.removeAttribute("inert"));
    window.dispatchEvent(new Event("glassredraw"));
    removeEventListener("resize", place);
    removeEventListener("keydown", onKey);
    setTimeout(() => intro.remove(), 1000);
  }

  function next() {
    if (done) return;
    hint.classList.add("off");
    if (step < QUESTIONS.length) { show(QUESTIONS[step]); step++; }
    else finish();
  }

  function onKey(e) {
    if (e.key === "Escape") { finish(); }
    else if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") { e.preventDefault(); next(); }
  }

  intro.addEventListener("click", next);
  document.getElementById("intro-skip").addEventListener("click", e => { e.stopPropagation(); finish(); });
  addEventListener("keydown", onKey);
  window.dispatchEvent(new Event("glassredraw"));
})();
