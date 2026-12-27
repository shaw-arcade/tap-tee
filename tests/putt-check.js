// Putting check for Tap Tee. Run from the game folder: node tests/putt-check.js
// It plays thousands of putts on the fixed course with the game's own rules and fails if:
//   1. a ball stops with its middle inside the cup and is still called a miss, or
//   2. a ball crosses the cup too fast and the game does not mark where (the screen needs that
//      mark to show the hop), or the words do not say it was too fast.
// Why: on 2026-12-27 soft putts that died in the cup were scored as a miss plus a tap in.
const fs = require("fs"), vm = require("vm"), path = require("path");
const file = process.argv[2] || path.join(__dirname, "..", "index.html");
const box = { console }; box.globalThis = box; vm.createContext(box);
vm.runInContext(fs.readFileSync(file, "utf8").match(/<script id="logic">([\s\S]*?)<\/script>/)[1], box);
const T = box.TT, course = T.makeCourse(T.COURSES[0].seed);
let seed = 2026;
const any = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const bell = () => Math.sqrt(-2 * Math.log(any() + 1e-12)) * Math.cos(6.283185 * any());
const gap = (a, b, p) => {                      // closest a path step comes to the cup
  const sx = b.x - a.x, sy = b.y - a.y, len = sx * sx + sy * sy || 1e-12;
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * sx + (p.y - a.y) * sy) / len));
  return Math.hypot(p.x - a.x - sx * k, p.y - a.y - sy * k);
};
const tooFast = ["Lipped out, too fast", "Too fast, over the cup", "Nice lag"];
let putts = 0, holed = 0, crossed = 0; const bad = [];
for (let i = 0; i < 18; i++) {
  const h = course[i];
  for (const feet of [2, 3, 5, 8, 12, 20, 35, 60]) for (let a = 0; a < 6.28; a += 0.7) {
    const ball = { x: h.pin.x + Math.cos(a) * feet / 3, y: h.pin.y + Math.sin(a) * feet / 3 };
    if (T.terrain(h, ball.x, ball.y) !== "green") continue;
    for (let n = 0; n < 24; n++) {
      const s = T.newRound(T.COURSES[0].seed);
      s.hole = i; s.strokes = 1; s.ball = { ...ball }; s.pow.off = true;
      const best = T.idealInputs(s, {}), shot = T.nextShot(s, { pick: best.pick, target: best.target });
      if (!shot.putt) continue;
      // one in three is dead on line and soft or hard, the rest are normal slips
      const line = n % 3 === 0, aim = best.aim + (line ? 0 : bell() * 2.5 * T.DEG), power = best.power + (line ? any() * 0.6 - 0.15 : bell() * 0.09);
      const out = T.hit(s, { ...best, aim, power: Math.max(0.02, Math.min(1, power)) });
      putts++;
      if (out.holed) { holed++; continue; }
      const cup = T.TUNE.cup * (shot.cup || 1), rest = Math.hypot(out.land.x - h.pin.x, out.land.y - h.pin.y);
      let near = Infinity;
      for (let j = 1; j < out.path.length; j++) near = Math.min(near, gap(out.path[j - 1], out.path[j], h.pin));
      const where = "hole " + (i + 1) + ", " + feet + " ft";
      if (rest < cup) bad.push(where + ": stopped " + (rest * 36).toFixed(1) + " in from the middle of the cup but was called a miss");
      else if (near < cup) {
        crossed++;
        if (out.cupAt === null || out.cupAt === undefined) bad.push(where + ": crossed the cup too fast with no mark for the hop");
        else if (!tooFast.includes(out.why)) bad.push(where + ": crossed the cup too fast but the words were \"" + out.why + "\"");
      }
    }
  }
}
console.log(putts + " putts, " + holed + " holed, " + crossed + " crossed the cup too fast, " + bad.length + " problems");
for (const line of bad.slice(0, 8)) console.log("  " + line);
if (!putts || bad.length) { console.log("FAIL"); process.exit(1); }
console.log("PASS");
