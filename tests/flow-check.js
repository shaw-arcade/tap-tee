// Checks the slower timing: good shots in a row slow the aim line and the power meter, and a bad shot or a missed putt ends it.
// Run from the repo: node tests/flow-check.js [file]
const fs = require("fs"), vm = require("vm"), path = require("path");
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, "..", "index.html"), "utf8");
const box = { console }; vm.createContext(box);
vm.runInContext(html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1], box);
const T = box.TT, F = T.FLOW, SEED = T.COURSES[0].seed;
let bad = 0, n = 7;
const check = (ok, what) => { if (!ok) { bad++; if (bad < 20) console.log("PROBLEM", what); } };
const rnd = () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
const near = (a, b) => Math.abs(a - b) < 1e-9;

// The list of speeds: normal first, slower with every step, and the extra one is clearly the slowest.
check(F.speed[0] === 1 && F.speed.length === F.extra + 1 && F.extra === F.most + 1, "the list of speeds has the wrong size");
check(F.speed.every((v, i) => !i || v < F.speed[i - 1]) && F.speed[F.extra] >= 0.3, "each step must be slower than the one before");
check(F.speed[F.most] - F.speed[F.extra] >= 0.08, "the extra slow shot is not much slower");

const seen = { up: 0, two: 0, lost: 0, lag: 0, far: 0, after: 0, carried: 0 };
function shoot(s, miss) {
  const was = s.flow, plain = T.nextShot({ ...s, flow: 0 }), shot = T.nextShot(s), good = T.solveFor(s, shot);
  check(near(shot.period * F.speed[was], plain.period) && near(shot.meterTime * F.speed[was], plain.meterTime), "wrong speed at step " + was);
  const { period, meterTime, ...rest } = shot, { period: p0, meterTime: m0, ...rest0 } = plain;
  check(JSON.stringify(rest) === JSON.stringify(rest0), "slower timing changed more than the timing");
  T.addTime(s, 6);
  const o = T.hit(s, { pick: shot.pick, target: shot.target, aim: good.aim + (rnd() * 2 - 1) * miss * shot.amp, power: Math.min(1, Math.max(0, good.power + (rnd() * 2 - 1) * miss / 3)) });
  // The rule, worked out again from what the player sees.
  const taps = [o.aimRating, o.powerRating], base = Math.min(was, F.most);
  const far = o.holed && (!o.shot.putt || o.shot.dist * 3 >= F.farPutt);
  const lost = !!o.trouble || taps.includes("Miss") || (o.shot.putt && !o.holed);
  const want = far ? F.extra : lost ? 0 : Math.min(F.most, base + (o.perfect ? 2 : 1));
  check(s.flow === want, "step " + was + " became " + s.flow + ", not " + want + " (" + taps + ", " + (o.trouble || o.why || "fine") + ")");
  if (far) seen.far++; else if (lost) { seen.lost += was > 0; seen.lag += !!o.niceLag; } else { seen.up++; seen.two += o.perfect; }
  if (was === F.extra && !far) { seen.after++; check(s.flow === (lost ? 0 : F.most), "after the extra slow shot the step is " + s.flow); }
  return o;
}
let shots = 0;
for (const run of [false, true]) for (const miss of [0, 0.03, 0.08, 0.15, 0.3]) for (let i = 0; i < (miss ? 30 : 2); i++) {
  const s = T.newRound(SEED, run); s.rng = (s.rng + i * 7919) | 0;
  check(s.flow === 0, "a round must start at normal speed");
  for (let guard = 0; !s.over && s.card.length < 40 && guard < 900; guard++) {
    shoot(s, miss); shots++;
    if (s.holeDone) { const was = s.flow; T.advance(s); if (!s.over) { seen.carried += was > 0; check(s.flow === was, "the next hole changed the timing"); } }
  }
}
// Hole outs from far away: chips from off the green, and long putts. A short putt is only a normal step.
let chips = 0, longs = 0, shorts = 0;
for (let i = 0; i < 4000 && (chips < 5 || longs < 5 || shorts < 5); i++) {
  const s = T.newRound(SEED); s.hole = i % 18; s.rng = (s.rng + i * 7919) | 0; s.strokes = 1;
  const pin = T.getHole(s).pin, a = rnd() * 6.283, far = [4, 12, 17][i % 3];
  s.ball = { x: pin.x + Math.cos(a) * far, y: pin.y + Math.sin(a) * far };
  const o = shoot(s, 0);
  if (!o.holed) continue;
  if (!o.shot.putt) { chips++; check(s.flow === F.extra, "a chip in did not give the extra slow shot"); }
  else if (o.shot.dist * 3 >= F.farPutt) { longs++; check(s.flow === F.extra, "a long putt did not give the extra slow shot"); }
  else { shorts++; check(s.flow > 0 && s.flow <= 2, "a short putt gave " + s.flow + " steps"); }
}
check(longs >= 5 && shorts >= 5, "too few putts to judge: " + [chips, longs, shorts]);
for (const k of ["up", "two", "lost", "lag", "far", "after", "carried"]) check(seen[k] > 5, "too few cases of " + k + ": " + seen[k]);

// Rounds saved by older versions had power-ups. They must load, play on, and start at normal speed.
const old = { ...T.newRound(SEED), pow: { held: { mulligan: 2 }, wind: 0.5, zone: true }, undo: { ok: true, was: {} }, powers: 4 };
delete old.flow;
const back = T.fixRound(JSON.parse(JSON.stringify(old)));
check(back.flow === 0 && !("pow" in back) && !("undo" in back), "an old saved round did not load clean");
check(T.getHole(back).wind === T.getHole(T.newRound(SEED)).wind, "an old power-up still changes the wind");
shoot(back, 0.05);
for (const [v, want] of [[3, 3], [F.extra, F.extra], [99, F.extra], [-2, 0], ["2", 0], [null, 0], [1.5, 0]]) check(T.fixRound({ ...T.newRound(SEED), flow: v }).flow === want, "a saved step of " + v + " loads wrong");
console.log(shots + " shots: " + JSON.stringify(seen) + ", " + chips + " chip ins, " + longs + " long putts, " + bad + " problems");
console.log(bad ? "FAIL" : "PASS");
process.exit(bad ? 1 : 0);
