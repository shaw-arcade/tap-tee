// Checks Quick mode: three holes picked by the date, played start to end by a steady test player.
// Run from the repo: node tests/quick-check.js [file]
const fs = require("fs"), vm = require("vm"), path = require("path");
const html = fs.readFileSync(process.argv[2] || path.join(__dirname, "..", "index.html"), "utf8");
const box = { console }; vm.createContext(box);
vm.runInContext(html.match(/<script id="logic">([\s\S]*?)<\/script>/)[1], box);
const T = box.TT, SEED = T.COURSES[0].seed, course = T.makeCourse(SEED);
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; if (bad < 20) console.log("PROBLEM", what); } };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// The holes: one of each par, in order, the same for everyone on a day, and a good mix over a year.
const seen = {}, days = [];
for (let d = new Date(2027, 0, 1); d.getFullYear() === 2027; d.setDate(d.getDate() + 1)) days.push(T.dayId(d));
for (const day of days) {
  const holes = T.quickHoles(SEED, day);
  check(same(holes, T.quickHoles(SEED, day)), day + " changed");
  check(holes.length === 3 && holes[0] < holes[1] && holes[1] < holes[2], day + " order " + holes);
  check(same(holes.map(i => course[i].par).sort(), [3, 4, 5]), day + " pars");
  for (const i of holes) seen[i + 1] = (seen[i + 1] || 0) + 1;
}
check(Object.keys(seen).length === 18, "some holes never come up");

// Play one round. miss is the size of a random tap error.
function play(s, miss, rnd) {
  const visited = [];
  let guard = 0, passed = 0;
  while (!s.over && guard++ < 400) {
    if (visited[visited.length - 1] !== s.hole) visited.push(s.hole);
    const shot = T.nextShot(s), good = T.solveFor(s, shot);
    T.addTime(s, 6);
    const before = s.pace, o = T.hit(s, { ...shot, aim: good.aim + (rnd() * 2 - 1) * miss * shot.amp, power: Math.min(1, Math.max(0, good.power + (rnd() * 2 - 1) * miss / 3)) , target: shot.target, pick: shot.pick });
    passed = s.pace - before;
    if (o.earned && s.holeDone && visited.length === (s.holes ? s.holes.length : 18)) check(!o.earned.length, "earned after the last hole " + o.earned);
    if (s.holeDone) T.advance(s);
  }
  return { visited, passed };
}
let n = 7;
const rnd = () => { n = (n * 1103515245 + 12345) % 2147483648; return n / 2147483648; };
let shots = 0, rounds = 0;
for (const day of days.slice(0, 120)) {
  const holes = T.quickHoles(SEED, day), s = T.newRound(SEED, holes), { visited } = play(s, 0.2, rnd);
  check(s.over && same(visited, holes), day + " played " + visited + " not " + holes);
  check(s.card.length === 3 && s.card.reduce((a, c) => a + c.par, 0) === 12, day + " card");
  check(s.stats.fairwaysOf === 2, day + " fairways");
  check(T.fixRound(JSON.parse(JSON.stringify(s))).holes.length === 3, day + " saved round lost its holes");
  shots += T.strokesSoFar(s); rounds++;
}
// A normal round still goes through all 18 and has no list of holes.
const full = T.newRound(SEED), run = play(full, 0.2, rnd);
check(!("holes" in full) && full.card.length === 18 && same(run.visited, [...Array(18).keys()]), "a normal round is not 18 holes");
console.log(days.length + " days, " + rounds + " quick rounds, " + (shots / rounds).toFixed(1) + " shots each (par 12), " + bad + " problems");
console.log("holes picked in a year:", JSON.stringify(seen));
console.log(bad ? "FAIL" : "PASS");
process.exit(bad ? 1 : 0);
