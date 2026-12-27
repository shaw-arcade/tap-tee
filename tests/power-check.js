// Power-up check for Tap Tee. Run from the game folder: node tests/power-check.js
// A putt help (Kick In, Green Light) that is tapped on the fringe and never gets its putt,
// because a chip ended the hole, must go back to the saved ones. It fails if one is lost.
const fs = require("fs"), vm = require("vm"), path = require("path");
const file = process.argv[2] || path.join(__dirname, "..", "index.html");
const src = fs.readFileSync(file, "utf8").match(/<script id="logic">([\s\S]*?)<\/script>/)[1];
const g = { console, Math, JSON, Object, Array, Number, String, Date, Set, Map };
g.globalThis = g; vm.createContext(g); vm.runInContext(src, g);
const T = g.TT;
let tapped = 0, ended = 0, back = 0, lost = 0;
for (let hole = 0; hole < 18; hole++) for (const id of ["kick", "light"]) {
  const s = T.newRound(3335); s.hole = hole;
  const h = T.getHole(s), pin = h.pin;
  let spot = null;
  for (let r = 2; r < 14 && !spot; r += 0.5) for (let a = 0; a < 6.28 && !spot; a += 0.2) {
    const b = { x: pin.x + Math.cos(a) * r, y: pin.y + Math.sin(a) * r };
    if (T.terrain(h, b.x, b.y) === "fringe") spot = b;
  }
  if (!spot) continue;
  s.ball = spot; s.strokes = 2; s.pow.held[id] = 1;
  if (!T.usePower(s, id, { pick: T.PUTTER }, id === "light" ? "slow" : undefined)) continue;
  tapped++;
  const want = { pick: 12 }, inp = T.idealInputs(s, want), out = T.hit(s, { aim: inp.aim, power: inp.power, ...want });
  if (!s.holeDone || out.shot.putt) continue;
  ended++;
  const on = id === "kick" ? s.pow.kick : s.pow.light, held = s.pow.held[id] - (out.earned.includes(id) ? 1 : 0);
  if (held === 1 && !on) back++; else lost++;
}
console.log("tapped", tapped, "| hole ended by a chip", ended, "| help came back", back, "| help lost", lost);
const good = ended > 10 && lost === 0;
console.log(good ? "PASS" : "FAIL");
process.exit(good ? 0 : 1);
