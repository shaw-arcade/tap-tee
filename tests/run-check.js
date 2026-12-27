// Checks Par or Bust: holes keep coming at par or better, and the first one over par ends the run.
// Run from the repo: node tests/run-check.js [file]
const fs = require("fs"), vm = require("vm"), path = require("path");
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, "..", "index.html"), "utf8");
const box = { console }; vm.createContext(box);
vm.runInContext(html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1], box);
const T = box.TT, SEED = T.COURSES[0].seed;
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; if (bad < 20) console.log("PROBLEM", what); } };
let n = 7;
const rnd = () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };

function shoot(s, miss) {
  const shot = T.nextShot(s), good = T.solveFor(s, shot);
  T.addTime(s, 6);
  return T.hit(s, { ...shot, aim: good.aim + (rnd() * 2 - 1) * miss * shot.amp, power: Math.min(1, Math.max(0, good.power + (rnd() * 2 - 1) * miss / 3)), target: shot.target, pick: shot.pick });
}
// Play a run. stop is the most holes to play, so a flawless player does not go on for ever.
function play(s, miss, stop) {
  const visited = [];
  let guard = 0;
  while (!s.over && s.card.length < stop && guard++ < 4000) {
    if (!s.strokes && !s.holeDone) visited.push(s.hole);
    const o = shoot(s, miss), par = T.getHole(s).par;
    if (!s.holeDone) check(s.strokes < par, "still playing hole " + (s.hole + 1) + " after " + s.strokes + " shots, par " + par);
    else {
      const c = s.card[s.card.length - 1], over = c.strokes > c.par;
      check(T.busted(s) === over, "busted is wrong at " + c.strokes + " on a par " + c.par);
      check(!c.picked || over, "a hole that was not finished counts as par");
      if (over) check(!o.earned.length, "earned after the run ended: " + o.earned);
      T.advance(s);
      check(s.over === over, over ? "the run went on after a bogey" : "the run ended at par or better");
    }
  }
  return visited;
}
let runs = 0, longest = 0, total = 0, past18 = 0, saves = 0;
for (const miss of [0, 0.05, 0.1, 0.2, 0.4]) for (let i = 0; i < (miss ? 60 : 1); i++) {
  const s = T.newRound(SEED, undefined, true);
  s.rng = (s.rng + i * 7919) | 0;
  const visited = play(s, miss, 45), made = T.inARow(s);
  check(visited.every((h, k) => h === k % 18), "holes out of order " + visited);
  check(made === s.card.filter(c => c.strokes <= c.par).length, "count is " + made);
  check(s.card.slice(0, -1).every(c => c.strokes <= c.par), "a bogey before the end");
  const back = T.fixRound(JSON.parse(JSON.stringify(s)));
  check(back.run === true && T.inARow(back) === made, "a saved run changed");
  runs++; total += made; longest = Math.max(longest, made); past18 += made > 18;
}
// A Mulligan can still save a run, and the count goes on from there.
for (let i = 0; i < 400 && saves < 40; i++) {
  const s = T.newRound(SEED, undefined, true);
  s.rng = (s.rng + i * 104729) | 0; T.addHeld(s.pow, "mulligan");
  let guard = 0;
  while (!s.over && guard++ < 400) {
    shoot(s, 0.3);
    if (!s.holeDone) continue;
    if (T.busted(s)) {
      check(T.canRedo(s) || !s.pow.held.mulligan, "a saved Mulligan could not be used on a bust");
      if (!T.canRedo(s)) break;
      const before = s.card.length;
      check(T.redo(s) && !T.busted(s) && !s.holeDone && s.card.length === before - 1, "a Mulligan did not bring the run back");
      saves++; break;
    }
    T.advance(s);
  }
}
check(saves > 10, "too few Mulligans to judge");
// Also when a chip stops so close that the tap in is counted, which makes the bogey right away.
let tapIns = 0;
for (let i = 0; i < 600 && tapIns < 5; i++) {
  const s = T.newRound(SEED, undefined, true), h = T.getHole(s);
  s.rng = (s.rng + i * 7919) | 0; T.addHeld(s.pow, "mulligan");
  s.ball = { x: h.pin.x + 3, y: h.pin.y - 24 }; s.strokes = h.par - 1;
  const o = shoot(s, 0.02);
  if (!o.gimme || o.shot.putt) continue;
  tapIns++;
  check(T.busted(s) && T.canRedo(s) && T.redo(s) && s.strokes === h.par - 1, "no Mulligan after a chip and a tap in");
}
check(tapIns === 5, "too few chips to judge, " + tapIns);
// The other two kinds of round do not change.
const full = T.newRound(SEED), quick = T.newRound(SEED, T.quickHoles(SEED, "2027-01-01"));
check(!("run" in full) && !("run" in quick), "other rounds have run in them");
for (const s of [full, quick]) { let guard = 0; while (!s.over && guard++ < 400) { shoot(s, 0.4); check(!T.busted(s), "busted outside a run"); if (s.holeDone) T.advance(s); } }
check(full.card.length === 18 && quick.card.length === 3, "other rounds are the wrong length");
check(full.card.some(c => c.strokes > c.par), "the 18-hole test never made a bogey");
console.log(runs + " runs, " + (total / runs).toFixed(1) + " holes each, longest " + longest + ", " + past18 + " went past 18, " + saves + " Mulligan saves, " + bad + " problems");
console.log(bad ? "FAIL" : "PASS");
process.exit(bad ? 1 : 0);
