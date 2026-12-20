"use strict";
/*
 * Aurora Courier — an original little flight game.
 * One mail plane, three legs of polar night, golden post rings to
 * thread, storm rocks and geese to dodge, and a runway of lanterns
 * waiting at the end. Everything is drawn and sounded in code:
 * no images, no fonts, no network.
 */

const W = 1280;
const H = 720;
const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");

// ---------- small helpers ----------
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const dist2 = (ax, ay, bx, by) => {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
};

// A seeded generator keeps the screenshot scenes and the first leg
// identical for every pilot, while later legs reseed from the clock.
function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
let rng = makeRng(20261220);
const rand = (lo, hi) => lo + rng() * (hi - lo);
const pick = (arr) => arr[Math.floor(rng() * arr.length) % arr.length];

// ---------- game state ----------
const LEGS = [
  { name: "Leg 1 · Fjord of Lanterns", length: 5200, rocks: 0.55, geese: 0.35 },
  { name: "Leg 2 · The Howling Gap", length: 6200, rocks: 0.8, geese: 0.55 },
  { name: "Leg 3 · Aurora Straight", length: 7000, rocks: 1.0, geese: 0.75 },
];

const game = {
  mode: "title", // title | flying | paused | won | lost
  leg: 0,
  travelled: 0,
  score: 0,
  letters: 0,
  ringsHit: 0,
  ringsSeen: 0,
  combo: 0,
  bestCombo: 0,
  nearMisses: 0,
  hull: 100,
  fuel: 100,
  time: 0,
  shake: 0,
  flash: 0,
  message: "",
  messageUntil: 0,
  wind: 0,
  muted: false,
  difficulty: 1, // 0 gentle, 1 standard, 2 stormy
};

const plane = {
  x: 240, y: 360, vx: 0, vy: 0, tilt: 0, prop: 0, invuln: 0,
};

let rings = [];
let rocks = [];
let geese = [];
let cans = [];
let clouds = [];
let stars = [];
let sparks = [];
let floaters = [];
let spawnClock = 0;

function seedSky() {
  const skyRng = makeRng(99173);
  stars = [];
  for (let i = 0; i < 170; i++) {
    stars.push({
      x: skyRng() * W,
      y: skyRng() * 470,
      r: 0.7 + skyRng() * 1.9,
      tw: skyRng() * Math.PI * 2,
    });
  }
  clouds = [];
  for (let i = 0; i < 14; i++) {
    clouds.push({
      x: skyRng() * (W + 300) - 150,
      y: 60 + skyRng() * 430,
      s: 0.55 + skyRng() * 1.15,
      drift: 6 + skyRng() * 16,
      warm: skyRng() > 0.72,
    });
  }
}

function resetRun() {
  game.leg = 0;
  game.travelled = 0;
  game.score = 0;
  game.letters = 0;
  game.ringsHit = 0;
  game.ringsSeen = 0;
  game.combo = 0;
  game.bestCombo = 0;
  game.nearMisses = 0;
  game.hull = 100;
  game.fuel = 100;
  game.time = 0;
  game.shake = 0;
  game.flash = 0;
  plane.x = 240;
  plane.y = 360;
  plane.vx = 0;
  plane.vy = 0;
  plane.tilt = 0;
  plane.invuln = 0;
  rings = [];
  rocks = [];
  geese = [];
  cans = [];
  sparks = [];
  floaters = [];
  spawnClock = 0.4;
  rng = makeRng(20261220 + game.difficulty * 777);
  seedSky();
  say("Thread the golden rings. Mind the rocks!", 3.2);
}

function say(text, seconds) {
  game.message = text;
  game.messageUntil = game.time + seconds;
}

function addFloater(x, y, text, colour) {
  floaters.push({ x, y, text, colour, life: 1.25 });
}

function burst(x, y, colour, count, speed) {
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const v = speed * (0.35 + rng() * 0.85);
    sparks.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 26,
      life: 0.55 + rng() * 0.6,
      colour,
      r: 1.6 + rng() * 2.6,
    });
  }
}

// ---------- input ----------
const keys = new Set();
const pointer = { active: false, x: 0, y: 0 };

window.addEventListener("keydown", (event) => {
  const k = event.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
    event.preventDefault();
  }
  keys.add(k);
  if (k === "enter" && game.mode !== "flying") startFlight();
  if (k === "p") togglePause();
  if (k === "m") toggleSound();
  if (k === " " && game.mode === "flying") ringBell();
  if (game.mode === "title" && ["1", "2", "3"].includes(k)) {
    game.difficulty = Number(k) - 1;
  }
});
window.addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}
canvas.addEventListener("pointerdown", (event) => {
  const p = canvasPoint(event);
  pointer.active = true;
  pointer.x = p.x;
  pointer.y = p.y;
  if (game.mode === "title" || game.mode === "won" || game.mode === "lost") {
    startFlight();
  }
});
canvas.addEventListener("pointermove", (event) => {
  if (!pointer.active) return;
  const p = canvasPoint(event);
  pointer.x = p.x;
  pointer.y = p.y;
});
window.addEventListener("pointerup", () => { pointer.active = false; });

// ---------- sound: tiny synth, no assets ----------
let audioCtx = null;
function ensureAudio() {
  if (audioCtx || game.muted) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC) audioCtx = new AC();
}
function tone(freq, dur, type, gain, slideTo) {
  if (!audioCtx || game.muted) return;
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const amp = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(amp).connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}
const sfx = {
  ring(combo) { tone(660 + combo * 55, 0.22, "sine", 0.16, 990 + combo * 70); },
  letter() { tone(880, 0.14, "triangle", 0.14, 1320); },
  fuel() { tone(392, 0.2, "triangle", 0.15, 587); },
  thud() { tone(120, 0.3, "sawtooth", 0.16, 55); },
  goose() { tone(740, 0.16, "square", 0.06, 520); },
  bell() { tone(1568, 0.5, "sine", 0.12); tone(2093, 0.38, "sine", 0.07); },
  win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.34, "triangle", 0.16), i * 130)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.36, "triangle", 0.15), i * 150)); },
};

// ---------- spawning ----------
function spawnAhead() {
  const leg = LEGS[game.leg];
  const diffScale = [0.75, 1, 1.3][game.difficulty];
  const roll = rng();
  if (roll < 0.34) {
    rings.push({
      x: W + 90, y: rand(130, 560), r: rand(46, 58),
      spin: rand(0, Math.PI * 2), judged: false, hit: false,
    });
    game.ringsSeen += 1;
  } else if (roll < 0.34 + 0.34 * leg.rocks * diffScale) {
    const top = rng() > 0.5;
    rocks.push({
      x: W + 110,
      y: top ? rand(70, 210) : rand(500, 640),
      r: rand(34, 62),
      spin: rand(0, Math.PI * 2),
      wobble: rand(0, Math.PI * 2),
      counted: false,
    });
  } else if (roll < 0.86) {
    const fromLeft = rng() > 0.78;
    geese.push({
      x: fromLeft ? -70 : W + 80,
      y: rand(120, 540),
      vx: fromLeft ? rand(150, 210) : -rand(60, 120),
      flap: rand(0, Math.PI * 2),
      bob: rand(0, Math.PI * 2),
      honked: false,
    });
  } else if (game.fuel < 72 || rng() > 0.45) {
    cans.push({ x: W + 80, y: rand(140, 540), bob: rand(0, Math.PI * 2) });
  } else {
    rings.push({
      x: W + 90, y: rand(130, 560), r: rand(46, 58),
      spin: rand(0, Math.PI * 2), judged: false, hit: false,
    });
    game.ringsSeen += 1;
  }
}

function hurt(amount, why) {
  if (plane.invuln > 0) return;
  plane.invuln = 1.1;
  game.hull = clamp(game.hull - amount, 0, 100);
  game.combo = 0;
  game.shake = 13;
  game.flash = 0.32;
  burst(plane.x, plane.y, "#ffb15e", 22, 210);
  say(why, 2.1);
  sfx.thud();
  if (game.hull <= 0) endRun(false, "The little plane came down in the snow.");
}

function endRun(won, reason) {
  game.mode = won ? "won" : "lost";
  game.endReason = reason;
  if (won) {
    game.score += Math.round(game.hull) * 4 + Math.round(game.fuel) * 3;
    burst(plane.x + 60, plane.y - 40, "#6ff2c4", 46, 260);
    burst(plane.x - 30, plane.y - 70, "#ffc95e", 38, 230);
    sfx.win();
  } else {
    burst(plane.x, plane.y, "#ff8a5e", 42, 250);
    sfx.lose();
  }
}

function ringBell() {
  sfx.bell();
  addFloater(plane.x + 54, plane.y - 52, "ding!", "#ffe9b0");
  // The bell startles nearby geese upward, a small mercy.
  for (const g of geese) {
    if (dist2(g.x, g.y, plane.x, plane.y) < 260 * 260) g.y -= 74;
  }
}

function update(dt) {
  game.time += dt;
  plane.prop += dt * (game.mode === "flying" ? 46 : 7);
  for (const c of clouds) {
    c.x -= c.drift * dt * (game.mode === "flying" ? 2.1 : 0.55);
    if (c.x < -280) { c.x = W + 240; c.y = rand(50, 500); }
  }
  for (const s of sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 190 * dt;
    s.life -= dt;
  }
  sparks = sparks.filter((s) => s.life > 0);
  for (const f of floaters) { f.y -= 44 * dt; f.life -= dt; }
  floaters = floaters.filter((f) => f.life > 0);
  game.shake = Math.max(0, game.shake - dt * 34);
  game.flash = Math.max(0, game.flash - dt);
  if (game.mode !== "flying") return;

  // Wind breathes in slow gusts; leg 3 breathes hardest.
  game.wind = Math.sin(game.time * 0.45 + game.leg * 1.7) * (14 + game.leg * 17);

  const boosting = keys.has("shift");
  const speed = boosting ? 415 : 285;
  let ax = 0;
  let ay = 0;
  if (keys.has("arrowleft") || keys.has("a")) ax -= 1;
  if (keys.has("arrowright") || keys.has("d")) ax += 1;
  if (keys.has("arrowup") || keys.has("w")) ay -= 1;
  if (keys.has("arrowdown") || keys.has("s")) ay += 1;
  if (pointer.active) {
    ax += clamp((pointer.x - plane.x) / 130, -1.25, 1.25);
    ay += clamp((pointer.y - plane.y) / 110, -1.25, 1.25);
  }
  plane.vx = lerp(plane.vx, ax * 265, 1 - Math.exp(-dt * 5.2));
  plane.vy = lerp(plane.vy, ay * 300 + game.wind, 1 - Math.exp(-dt * 5.2));
  plane.x = clamp(plane.x + plane.vx * dt, 84, W - 300);
  plane.y = clamp(plane.y + plane.vy * dt, 92, H - 118);
  plane.tilt = lerp(plane.tilt, clamp(plane.vy / 620, -0.42, 0.42), 1 - Math.exp(-dt * 6));
  plane.invuln = Math.max(0, plane.invuln - dt);

  game.travelled += speed * dt;
  game.fuel = clamp(game.fuel - dt * (boosting ? 2.5 : 1.45), 0, 100);
  game.score += dt * (boosting ? 7 : 4);
  if (game.fuel <= 0) {
    endRun(false, "Out of fuel over the dark fjord.");
    return;
  }

  const leg = LEGS[game.leg];
  if (game.travelled >= leg.length) {
    if (game.leg >= LEGS.length - 1) {
      endRun(true, "Every letter delivered before dawn.");
      return;
    }
    game.leg += 1;
    game.travelled = 0;
    game.fuel = clamp(game.fuel + 26, 0, 100);
    game.hull = clamp(game.hull + 12, 0, 100);
    rings = []; rocks = []; geese = []; cans = [];
    say(LEGS[game.leg].name + " — fuel and patches at the relay hut.", 3.4);
    sfx.letter();
  }

  spawnClock -= dt;
  if (spawnClock <= 0) {
    spawnAhead();
    spawnClock = rand(0.78, 1.22) / [1.12, 1, 0.86][game.difficulty];
  }

  const scroll = speed * dt;
  for (const r of rings) {
    r.x -= scroll;
    r.spin += dt * 1.6;
    if (!r.judged && Math.abs(r.x - plane.x) < 26) {
      r.judged = true;
      if (Math.abs(r.y - plane.y) < r.r - 8) {
        r.hit = true;
        game.ringsHit += 1;
        game.combo += 1;
        game.bestCombo = Math.max(game.bestCombo, game.combo);
        const gained = 120 + game.combo * 35;
        game.score += gained;
        game.letters += 1;
        addFloater(r.x, r.y - r.r - 14, "+" + gained + "  letter!", "#ffc95e");
        burst(r.x, r.y, "#ffc95e", 18, 170);
        sfx.ring(game.combo);
      } else {
        game.combo = 0;
        addFloater(r.x, r.y - r.r - 14, "missed the ring", "#b9d6f2");
      }
    }
  }
  rings = rings.filter((r) => r.x > -110);

  for (const rock of rocks) {
    rock.x -= scroll * 0.96;
    rock.wobble += dt * 0.8;
    const rr = rock.r * 0.82;
    if (dist2(rock.x, rock.y, plane.x, plane.y) < (rr + 30) * (rr + 30)) {
      hurt(17, "Storm rock! Hull patched with hope and tape.");
      plane.y += plane.y < rock.y ? -58 : 58;
    } else if (!rock.counted && rock.x < plane.x - 40) {
      rock.counted = true;
      const gap = Math.abs(rock.y - plane.y);
      if (gap < rr + 96) {
        game.nearMisses += 1;
        game.score += 45;
        addFloater(plane.x + 40, plane.y - 58, "near miss +45", "#6ff2c4");
      }
    }
  }
  rocks = rocks.filter((r) => r.x > -150);

  for (const g of geese) {
    g.x += (g.vx - speed * 0.62) * dt;
    g.flap += dt * 11;
    g.bob += dt * 2.4;
    const gy = g.y + Math.sin(g.bob) * 13;
    if (!g.honked && Math.abs(g.x - plane.x) < 300) {
      g.honked = true;
      sfx.goose();
    }
    if (dist2(g.x, gy, plane.x, plane.y) < 46 * 46) {
      hurt(11, "A goose objected to the flight plan.");
      g.y -= 120;
    }
  }
  geese = geese.filter((g) => g.x > -130 && g.x < W + 220);

  for (const can of cans) {
    can.x -= scroll;
    can.bob += dt * 2.8;
    const cy = can.y + Math.sin(can.bob) * 8;
    if (dist2(can.x, cy, plane.x, plane.y) < 58 * 58) {
      can.taken = true;
      game.fuel = clamp(game.fuel + 30, 0, 100);
      game.score += 60;
      addFloater(can.x, cy - 44, "fuel +30", "#8ef7ff");
      burst(can.x, cy, "#8ef7ff", 14, 140);
      sfx.fuel();
    }
  }
  cans = cans.filter((c) => !c.taken && c.x > -90);
}

// ---------- drawing ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#061633");
  sky.addColorStop(0.42, "#0d2c56");
  sky.addColorStop(0.74, "#17507a");
  sky.addColorStop(1, "#1d6a8a");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  for (const s of stars) {
    const a = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(game.time * 1.7 + s.tw));
    ctx.globalAlpha = a;
    ctx.fillStyle = "#eaf6ff";
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The moon, with a sleepy face the courier waves at.
  ctx.fillStyle = "#fdf3c9";
  ctx.beginPath();
  ctx.arc(1136, 104, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0d2c56";
  ctx.beginPath();
  ctx.arc(1112, 90, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(253,243,201,0.5)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(1136, 104, 56, 0, Math.PI * 2);
  ctx.stroke();

  drawAurora(0, "#46f2b6", 0.17);
  drawAurora(1, "#7a8cff", 0.12);
  drawAurora(2, "#ff7ad9", 0.07);
}

function drawAurora(band, colour, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colour;
  ctx.beginPath();
  const base = 66 + band * 46;
  ctx.moveTo(-40, base + 58);
  for (let x = -40; x <= W + 40; x += 80) {
    const y = base + Math.sin(x * 0.0042 + game.time * 0.5 + band * 2.1) * 34
      + Math.sin(x * 0.011 - game.time * 0.32) * 13;
    ctx.lineTo(x, y);
  }
  for (let x = W + 40; x >= -40; x -= 80) {
    const y = base + 92 + Math.sin(x * 0.0042 + game.time * 0.5 + band * 2.1) * 34;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMountains(offset, colour, peakBase, peakVar, seed) {
  const r = makeRng(seed);
  const peaks = [];
  for (let i = 0; i < 18; i++) peaks.push(peakBase - r() * peakVar);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-60, H);
  const step = (W + 240) / 16;
  const shift = -(offset % step);
  for (let i = 0; i < 17; i++) {
    const x = shift + i * step;
    ctx.lineTo(x + step * 0.5, peaks[(i + Math.floor(offset / step)) % peaks.length]);
    ctx.lineTo(x + step, H - 66);
  }
  ctx.lineTo(W + 60, H);
  ctx.closePath();
  ctx.fill();
}

function drawSeaAndShore() {
  const travel = game.travelled + game.leg * 6400;
  drawMountains(travel * 0.08, "#123a63", 520, 190, 4177);
  drawMountains(travel * 0.18, "#0c2c4e", 585, 150, 8123);

  const sea = ctx.createLinearGradient(0, H - 92, 0, H);
  sea.addColorStop(0, "#14607f");
  sea.addColorStop(1, "#082f4d");
  ctx.fillStyle = sea;
  ctx.fillRect(0, H - 92, W, 92);

  // Lantern reflections skating on the water.
  for (let i = 0; i < 46; i++) {
    const x = ((i * 173 - travel * 0.55) % (W + 80) + W + 80) % (W + 80) - 40;
    const y = H - 78 + (i % 6) * 13;
    ctx.globalAlpha = 0.28 + 0.3 * Math.sin(game.time * 2.2 + i * 1.7);
    ctx.fillStyle = i % 4 === 0 ? "#ffc95e" : "#9fe8ff";
    roundRect(x, y, 26 + (i % 3) * 12, 3, 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Snowy shore with tiny lit cabins scrolling past.
  ctx.fillStyle = "#dceefb";
  ctx.beginPath();
  ctx.moveTo(0, H - 64);
  for (let x = 0; x <= W; x += 90) {
    ctx.lineTo(x, H - 64 - Math.sin((x + travel * 0.4) * 0.01) * 7);
  }
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    const x = ((i * 331 - travel * 0.4) % (W + 260) + W + 260) % (W + 260) - 130;
    drawCabin(x, H - 106 - (i % 3) * 5, 0.8 + (i % 3) * 0.16);
  }
}

function drawCabin(x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = "#5a3a26";
  ctx.fillRect(-26, 0, 52, 34);
  ctx.fillStyle = "#f4fbff";
  ctx.beginPath();
  ctx.moveTo(-34, 2);
  ctx.lineTo(0, -24);
  ctx.lineTo(34, 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffd977";
  ctx.fillRect(-15, 11, 11, 12);
  ctx.fillRect(6, 11, 11, 12);
  ctx.fillStyle = "rgba(255,217,119,0.35)";
  ctx.beginPath();
  ctx.arc(0, 16, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCloud(c) {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(c.s, c.s);
  ctx.fillStyle = c.warm ? "rgba(255,205,170,0.16)" : "rgba(205,232,255,0.18)";
  const puffs = [[0, 0, 46], [42, 6, 34], [-44, 8, 32], [14, -16, 30], [-18, -12, 26]];
  for (const [x, y, r] of puffs) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRing(r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  const glow = ctx.createRadialGradient(0, 0, r.r * 0.4, 0, 0, r.r * 1.7);
  glow.addColorStop(0, r.hit ? "rgba(111,242,196,0.40)" : "rgba(255,201,94,0.38)");
  glow.addColorStop(1, "rgba(255,201,94,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r.r * 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 11;
  ctx.strokeStyle = r.hit ? "#6ff2c4" : "#ffc95e";
  ctx.beginPath();
  ctx.arc(0, 0, r.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#fff3d6";
  ctx.setLineDash([16, 20]);
  ctx.lineDashOffset = -r.spin * 22;
  ctx.beginPath();
  ctx.arc(0, 0, r.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // A wax-sealed letter rides the top of every post ring.
  ctx.rotate(Math.sin(r.spin) * 0.16);
  ctx.fillStyle = "#fff8ea";
  roundRect(-19, -r.r - 24, 38, 25, 4);
  ctx.fill();
  ctx.strokeStyle = "#d9b98a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-19, -r.r - 24);
  ctx.lineTo(0, -r.r - 9);
  ctx.lineTo(19, -r.r - 24);
  ctx.stroke();
  ctx.fillStyle = "#e05260";
  ctx.beginPath();
  ctx.arc(0, -r.r - 10, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRock(rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y + Math.sin(rock.wobble) * 5);
  ctx.rotate(Math.sin(rock.spin + game.time * 0.14) * 0.1);
  const body = ctx.createLinearGradient(0, -rock.r, 0, rock.r);
  body.addColorStop(0, "#5d718c");
  body.addColorStop(0.55, "#354a63");
  body.addColorStop(1, "#1d2f47");
  ctx.fillStyle = body;
  ctx.beginPath();
  const points = 9;
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const rr = rock.r * (0.78 + 0.3 * Math.abs(Math.sin(i * 2.7 + rock.spin)));
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr * 0.86;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "rgba(244,251,255,0.92)";
  ctx.beginPath();
  ctx.ellipse(-rock.r * 0.18, -rock.r * 0.58, rock.r * 0.52, rock.r * 0.24, -0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(159,232,255,0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-rock.r * 0.45, rock.r * 0.1);
  ctx.lineTo(-rock.r * 0.1, rock.r * 0.38);
  ctx.lineTo(rock.r * 0.28, rock.r * 0.18);
  ctx.stroke();
  // Warning lanterns blink on the worst rocks.
  if (Math.sin(game.time * 4 + rock.spin) > 0.25) {
    ctx.fillStyle = "#ff6b5e";
    ctx.beginPath();
    ctx.arc(rock.r * 0.34, -rock.r * 0.52, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,107,94,0.3)";
    ctx.beginPath();
    ctx.arc(rock.r * 0.34, -rock.r * 0.52, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGoose(g) {
  const y = g.y + Math.sin(g.bob) * 13;
  const flap = Math.sin(g.flap) * 0.72;
  ctx.save();
  ctx.translate(g.x, y);
  if (g.vx > 0) ctx.scale(-1, 1);
  ctx.fillStyle = "#f2f7fc";
  ctx.beginPath();
  ctx.ellipse(0, 0, 30, 15, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#d7e6f2";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-4, -4);
  ctx.quadraticCurveTo(-26, -26 - flap * 24, -48, -12 - flap * 34);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4, -2);
  ctx.quadraticCurveTo(20, -28 - flap * 22, 40, -16 - flap * 30);
  ctx.stroke();
  ctx.strokeStyle = "#f2f7fc";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(-24, -4);
  ctx.quadraticCurveTo(-40, -16, -48, -24);
  ctx.stroke();
  ctx.fillStyle = "#f2f7fc";
  ctx.beginPath();
  ctx.arc(-50, -26, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f2a93b";
  ctx.beginPath();
  ctx.moveTo(-58, -28);
  ctx.lineTo(-74, -23);
  ctx.lineTo(-58, -19);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#16324f";
  ctx.beginPath();
  ctx.arc(-53, -29, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e05260";
  ctx.fillRect(-42, -14, 13, 6);
  ctx.restore();
}

function drawCan(can) {
  const y = can.y + Math.sin(can.bob) * 8;
  ctx.save();
  ctx.translate(can.x, y);
  ctx.rotate(Math.sin(can.bob * 0.7) * 0.14);
  ctx.fillStyle = "rgba(142,247,255,0.28)";
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#e05260";
  roundRect(-17, -24, 34, 48, 7);
  ctx.fill();
  ctx.fillStyle = "#b73747";
  roundRect(-17, -24, 34, 11, 7);
  ctx.fill();
  ctx.strokeStyle = "#ffd9de";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-11, -8);
  ctx.lineTo(11, 14);
  ctx.moveTo(11, -8);
  ctx.lineTo(-11, 14);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("FUEL", 0, 38);
  ctx.restore();
}

function drawPlane() {
  const blink = plane.invuln > 0 && Math.sin(game.time * 26) > 0;
  ctx.save();
  ctx.translate(plane.x, plane.y);
  ctx.rotate(plane.tilt);
  if (blink) ctx.globalAlpha = 0.45;

  // Lantern beam sweeping the snow ahead.
  const beam = ctx.createLinearGradient(58, 6, 330, 66);
  beam.addColorStop(0, "rgba(255,231,160,0.34)");
  beam.addColorStop(1, "rgba(255,231,160,0)");
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(56, 2);
  ctx.lineTo(340, -34);
  ctx.lineTo(340, 92);
  ctx.closePath();
  ctx.fill();

  // Tail feathers first, then the round little fuselage.
  ctx.fillStyle = "#e05260";
  ctx.beginPath();
  ctx.moveTo(-52, -6);
  ctx.lineTo(-88, -38);
  ctx.lineTo(-76, -2);
  ctx.lineTo(-90, 24);
  ctx.lineTo(-52, 12);
  ctx.closePath();
  ctx.fill();
  const bodyGrad = ctx.createLinearGradient(0, -30, 0, 34);
  bodyGrad.addColorStop(0, "#ffe3a3");
  bodyGrad.addColorStop(0.45, "#f7b955");
  bodyGrad.addColorStop(1, "#dd8438");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 66, 27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#2b6ea8";
  ctx.beginPath();
  ctx.ellipse(-6, 15, 58, 13, 0, 0, Math.PI);
  ctx.fill();

  // Big friendly wing with a mail stripe.
  ctx.fillStyle = "#e05260";
  ctx.beginPath();
  ctx.moveTo(-8, 8);
  ctx.quadraticCurveTo(16, 52, 52, 58);
  ctx.quadraticCurveTo(30, 24, 18, 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#fff3d6";
  ctx.beginPath();
  ctx.moveTo(8, 30);
  ctx.quadraticCurveTo(28, 50, 52, 58);
  ctx.quadraticCurveTo(34, 34, 24, 18);
  ctx.closePath();
  ctx.fill();

  // Cockpit, pilot, scarf doing its own weather report.
  ctx.fillStyle = "#bdeaff";
  ctx.beginPath();
  ctx.ellipse(16, -20, 25, 17, -0.1, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(16, -20, 25, 17, -0.1, Math.PI * 1.08, Math.PI * 1.72);
  ctx.stroke();
  ctx.fillStyle = "#f4c49a";
  ctx.beginPath();
  ctx.arc(18, -24, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7a4a2b";
  ctx.beginPath();
  ctx.arc(18, -29, 10.5, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#16324f";
  ctx.beginPath();
  ctx.arc(22, -24, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#6ff2c4";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(8, -16);
  ctx.quadraticCurveTo(-22, -22 + Math.sin(game.time * 7) * 6, -48, -12 + Math.sin(game.time * 7 + 1.4) * 9);
  ctx.stroke();

  // Mail sacks and the painted roundel.
  ctx.fillStyle = "#8a5a34";
  roundRect(-38, 2, 30, 22, 8);
  ctx.fill();
  ctx.fillStyle = "#fff8ea";
  roundRect(-32, 6, 18, 12, 2);
  ctx.fill();
  ctx.fillStyle = "#e05260";
  ctx.beginPath();
  ctx.arc(-23, 12, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#fff3d6";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(38, 8, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#e05260";
  ctx.beginPath();
  ctx.arc(38, 8, 4.5, 0, Math.PI * 2);
  ctx.fill();

  // Propeller: two blurred arcs and a brass spinner.
  const sweep = Math.sin(plane.prop) * 40;
  ctx.strokeStyle = "rgba(240,248,255,0.75)";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(66, -sweep);
  ctx.lineTo(66, sweep);
  ctx.stroke();
  ctx.strokeStyle = "rgba(240,248,255,0.28)";
  ctx.beginPath();
  ctx.ellipse(66, 0, 7, 44, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#8a5a34";
  ctx.beginPath();
  ctx.arc(64, 0, 8, 0, Math.PI * 2);
  ctx.fill();

  // Skis, because the runway is a frozen lake.
  ctx.strokeStyle = "#5a3a26";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-24, 26);
  ctx.lineTo(-18, 40);
  ctx.moveTo(26, 24);
  ctx.lineTo(30, 40);
  ctx.stroke();
  ctx.strokeStyle = "#e05260";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-40, 42);
  ctx.quadraticCurveTo(0, 48, 52, 40);
  ctx.stroke();
  ctx.restore();
}

function panel(x, y, w, h) {
  ctx.fillStyle = "rgba(7,24,45,0.78)";
  roundRect(x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = "rgba(140,210,255,0.45)";
  ctx.lineWidth = 2;
  roundRect(x, y, w, h, 16);
  ctx.stroke();
}

function meter(x, y, w, label, value, colour) {
  ctx.fillStyle = "#cfe7ff";
  ctx.font = "700 14px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(label, x, y - 7);
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  roundRect(x, y, w, 14, 7);
  ctx.fill();
  ctx.fillStyle = value < 26 ? "#ff6b5e" : colour;
  if (value > 0) {
    roundRect(x, y, Math.max(14, w * clamp(value, 0, 100) / 100), 14, 7);
    ctx.fill();
  }
  ctx.fillStyle = "#fff";
  ctx.font = "700 13px system-ui, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText(Math.round(value) + "", x + w, y - 7);
}

function drawHud() {
  panel(22, 20, 360, 150);
  ctx.fillStyle = "#ffc95e";
  ctx.font = "800 25px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("SCORE " + Math.floor(game.score), 42, 56);
  ctx.fillStyle = "#eaf4ff";
  ctx.font = "600 16px system-ui, sans-serif";
  ctx.fillText("✉ letters " + game.letters + "    ◎ rings " + game.ringsHit + "/" + game.ringsSeen, 42, 84);
  ctx.fillText(game.combo > 1 ? "combo ×" + game.combo + " — keep threading!" : "combo —", 42, 108);
  meter(42, 134, 150, "HULL", game.hull, "#6ff2c4");
  meter(212, 134, 150, "FUEL", game.fuel, "#8ef7ff");

  // Route ribbon across the top: three legs, one lantern runway.
  panel(430, 20, 560, 74);
  ctx.fillStyle = "#eaf4ff";
  ctx.font = "700 16px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(LEGS[game.leg].name, 710, 47);
  const total = LEGS.reduce((sum, l) => sum + l.length, 0);
  const done = LEGS.slice(0, game.leg).reduce((sum, l) => sum + l.length, 0) + game.travelled;
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(472, 72);
  ctx.lineTo(948, 72);
  ctx.stroke();
  ctx.strokeStyle = "#ffc95e";
  ctx.beginPath();
  ctx.moveTo(472, 72);
  ctx.lineTo(472 + 476 * clamp(done / total, 0, 1), 72);
  ctx.stroke();
  for (let i = 0; i <= 3; i++) {
    const x = 472 + (476 * i) / 3;
    ctx.fillStyle = i <= game.leg ? "#ffc95e" : "#7fa8c9";
    ctx.beginPath();
    ctx.arc(x, 72, i === 3 ? 8 : 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillStyle = "#b9d6f2";
  ctx.fillText("home ✈", 948, 58);

  panel(1030, 20, 228, 74);
  ctx.fillStyle = "#eaf4ff";
  ctx.font = "700 15px system-ui, sans-serif";
  ctx.textAlign = "left";
  const windText = Math.abs(game.wind) < 8 ? "calm" : (game.wind > 0 ? "▼ pushing down" : "▲ lifting");
  ctx.fillText("wind " + windText, 1050, 50);
  ctx.fillStyle = "#b9d6f2";
  ctx.font = "600 14px system-ui, sans-serif";
  ctx.fillText("near misses " + game.nearMisses, 1050, 74);

  if (game.message && game.time < game.messageUntil) {
    ctx.font = "700 21px system-ui, sans-serif";
    const w = ctx.measureText(game.message).width + 44;
    panel((W - w) / 2, H - 158, w, 46);
    ctx.fillStyle = "#ffe9b0";
    ctx.textAlign = "center";
    ctx.fillText(game.message, W / 2, H - 128);
  }
}

function drawFloatersAndSparks() {
  for (const s of sparks) {
    ctx.globalAlpha = clamp(s.life, 0, 1);
    ctx.fillStyle = s.colour;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = "800 20px system-ui, sans-serif";
  ctx.textAlign = "center";
  for (const f of floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = f.colour;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function bigTitle(text, y, size, colour) {
  ctx.font = "900 " + size + "px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(4,14,30,0.55)";
  ctx.fillText(text, W / 2 + 4, y + 5);
  ctx.fillStyle = colour;
  ctx.fillText(text, W / 2, y);
}

function drawTitle() {
  drawHudlessScene();
  panel(300, 92, 680, 430);
  bigTitle("AURORA COURIER", 196, 64, "#ffc95e");
  ctx.fillStyle = "#eaf4ff";
  ctx.font = "600 21px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("The last mail plane of the polar night", W / 2, 238);
  ctx.font = "500 18px system-ui, sans-serif";
  ctx.fillStyle = "#b9d6f2";
  const lines = [
    "Thread golden post rings to collect letters and build combos.",
    "Dodge storm rocks and geese. Grab red fuel cans. Ride the wind.",
    "Three legs stand between you and the lantern runway at home.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 292 + i * 30));
  const names = ["1 · Gentle", "2 · Standard", "3 · Stormy"];
  names.forEach((name, i) => {
    const x = 402 + i * 168;
    const chosen = game.difficulty === i;
    ctx.fillStyle = chosen ? "#ffc95e" : "rgba(255,255,255,0.12)";
    roundRect(x, 402, 148, 44, 22);
    ctx.fill();
    ctx.fillStyle = chosen ? "#40260a" : "#eaf4ff";
    ctx.font = "700 17px system-ui, sans-serif";
    ctx.fillText(name, x + 74, 430);
  });
  ctx.fillStyle = "#6ff2c4";
  ctx.font = "800 24px system-ui, sans-serif";
  ctx.fillText("Press Enter or click to take off", W / 2, 492);
  ctx.fillStyle = "#9fc2e4";
  ctx.font = "500 15px system-ui, sans-serif";
  ctx.fillText("WASD / arrows / mouse steer · Shift boosts · Space rings the bell · P pauses · M mutes", W / 2, 566);
}

function drawEnd(won) {
  drawHudlessScene();
  panel(330, 118, 620, 452);
  bigTitle(won ? "MAIL DELIVERED!" : "DOWN IN THE SNOW", 216, 52, won ? "#6ff2c4" : "#ff9a7a");
  ctx.fillStyle = "#eaf4ff";
  ctx.font = "600 20px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(game.endReason || "", W / 2, 262);
  const rows = [
    ["Final score", Math.floor(game.score)],
    ["Letters delivered", game.letters],
    ["Rings threaded", game.ringsHit + " of " + game.ringsSeen],
    ["Best combo", "×" + game.bestCombo],
    ["Near misses", game.nearMisses],
    ["Hull / fuel left", Math.round(game.hull) + " / " + Math.round(game.fuel)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 322 + i * 36;
    ctx.fillStyle = "#b9d6f2";
    ctx.font = "600 18px system-ui, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(label, 440, y);
    ctx.fillStyle = "#ffc95e";
    ctx.font = "800 20px system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(String(value), 842, y);
  });
  ctx.fillStyle = "#6ff2c4";
  ctx.font = "800 23px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(won ? "Press Enter to fly the route again" : "Press Enter to dig out and retry", W / 2, 548);
}

function drawHudlessScene() {
  // Title and end screens keep the living sky behind their panels.
  for (const c of clouds) drawCloud(c);
  for (const r of rings) drawRing(r);
  for (const rock of rocks) drawRock(rock);
  for (const g of geese) drawGoose(g);
  for (const can of cans) drawCan(can);
  drawPlane();
  drawFloatersAndSparks();
}

function draw() {
  ctx.save();
  if (game.shake > 0) {
    ctx.translate((rng() - 0.5) * game.shake, (rng() - 0.5) * game.shake);
  }
  drawSky();
  drawSeaAndShore();
  if (game.mode === "title") {
    drawTitle();
  } else if (game.mode === "won" || game.mode === "lost") {
    drawEnd(game.mode === "won");
  } else {
    for (const c of clouds) drawCloud(c);
    for (const r of rings) drawRing(r);
    for (const rock of rocks) drawRock(rock);
    for (const g of geese) drawGoose(g);
    for (const can of cans) drawCan(can);
    drawPlane();
    drawFloatersAndSparks();
    drawHud();
    if (game.mode === "paused") {
      ctx.fillStyle = "rgba(4,14,30,0.55)";
      ctx.fillRect(0, 0, W, H);
      bigTitle("PAUSED", 350, 58, "#eaf4ff");
      ctx.fillStyle = "#b9d6f2";
      ctx.font = "600 20px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Press P to keep flying", W / 2, 396);
    }
  }
  ctx.restore();
  if (game.flash > 0) {
    ctx.fillStyle = "rgba(255,90,70," + (game.flash * 0.55) + ")";
    ctx.fillRect(0, 0, W, H);
  }
}

// ---------- flow ----------
function startFlight() {
  ensureAudio();
  if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
  resetRun();
  game.mode = "flying";
  document.getElementById("btn-start").textContent = "Restart flight";
}

function togglePause() {
  if (game.mode === "flying") game.mode = "paused";
  else if (game.mode === "paused") game.mode = "flying";
}

function toggleSound() {
  game.muted = !game.muted;
  document.getElementById("btn-sound").textContent = game.muted ? "Sound off" : "Sound on";
  if (!game.muted) ensureAudio();
}

document.getElementById("btn-start").addEventListener("click", startFlight);
document.getElementById("btn-pause").addEventListener("click", togglePause);
document.getElementById("btn-sound").addEventListener("click", toggleSound);

// Deterministic showcase scenes, used for the entry screenshots and
// handy for anyone who wants to peek at each screen: #title #play
// #win #loss. They stage the real entities, then freeze the clock.
function stageScene(name) {
  resetRun();
  game.time = 8.4;
  plane.x = 330;
  plane.y = 352;
  plane.tilt = -0.1;
  rings = [
    { x: 640, y: 330, r: 54, spin: 1.2, judged: false, hit: false },
    { x: 940, y: 240, r: 50, spin: 2.4, judged: false, hit: false },
    { x: 1150, y: 430, r: 52, spin: 0.4, judged: false, hit: false },
  ];
  rocks = [
    { x: 820, y: 560, r: 56, spin: 1.1, wobble: 0.6, counted: false },
    { x: 1080, y: 150, r: 44, spin: 2.2, wobble: 1.9, counted: false },
  ];
  geese = [
    { x: 760, y: 470, vx: -90, flap: 0.8, bob: 1.1, honked: true },
    { x: 1030, y: 520, vx: -90, flap: 2.2, bob: 2.6, honked: true },
  ];
  cans = [{ x: 468, y: 492, bob: 0.9 }];
  if (name === "play") {
    game.mode = "flying";
    game.leg = 1;
    game.travelled = 2600;
    game.score = 2840;
    game.letters = 9;
    game.ringsHit = 9;
    game.ringsSeen = 12;
    game.combo = 4;
    game.bestCombo = 6;
    game.nearMisses = 3;
    game.hull = 82;
    game.fuel = 64;
    game.wind = -24;
    addFloater(640, 248, "+260  letter!", "#ffc95e");
    burst(640, 330, "#ffc95e", 16, 150);
    say("Leg 2 · The Howling Gap — wind is lifting you.", 99);
  } else if (name === "win") {
    game.mode = "won";
    game.leg = 2;
    game.travelled = LEGS[2].length;
    game.score = 9120;
    game.letters = 31;
    game.ringsHit = 31;
    game.ringsSeen = 38;
    game.bestCombo = 9;
    game.nearMisses = 7;
    game.hull = 74;
    game.fuel = 41;
    game.endReason = "Every letter delivered before dawn.";
    burst(520, 250, "#6ff2c4", 26, 220);
    burst(780, 210, "#ffc95e", 22, 200);
  } else if (name === "loss") {
    game.mode = "lost";
    game.leg = 1;
    game.travelled = 3100;
    game.score = 3410;
    game.letters = 11;
    game.ringsHit = 11;
    game.ringsSeen = 17;
    game.bestCombo = 5;
    game.nearMisses = 4;
    game.hull = 0;
    game.fuel = 28;
    game.endReason = "The little plane came down in the snow.";
    plane.y = 470;
    plane.tilt = 0.34;
  } else {
    game.mode = "title";
  }
  draw();
}

const scene = (location.hash || "").replace("#", "");
seedSky();
if (["title", "play", "win", "loss"].includes(scene)) {
  stageScene(scene);
} else {
  resetRun();
  game.mode = "title";
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
