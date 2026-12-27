/* Pause running (28 Dec 2026): training/overrides.js. Runs become swims, everything else stays (Georgi: "only
   running is to be avoided"). Run: node training/norun-check.js */
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const ctx = vm.createContext({ localStorage: { getItem: () => null } });
for (const f of ['plan.js', '../holidays/holidays-data.js', '../shared/travel.js', 'overrides.js'])
  vm.runInContext(fs.readFileSync(__dirname + '/' + f, 'utf8'), ctx);
const { W, OV, dayDate } = vm.runInContext('({W,OV,dayDate})', ctx);
const day = (wi, d, st) => { OV.set(st); return JSON.parse(JSON.stringify(OV.day(wi, d))); };
const names = (wi, d, st) => day(wi, d, st).filter(r => !r.skip && !r.out && r.x.z !== 'yoga').map(r => r.x.t);
const ON = { noRun: [{ from: '2026-12-28', to: '' }] };

// Week 10 (28 Dec): each run is a swim, first in the day as the run was; strength is untouched.
assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6].map(d => names(9, d, ON).join(' + ')),
  ['Swim 30 min', 'Swim 30 min', 'Swim 30 min + Gym B: upper body', 'Swim 30 min + Core + hips 25 min', 'Swim 40 min', 'Rest', 'Hybrid session C1']);

// Every week: no run is left, and what is not a run is exactly as planned, on the same key.
const RUNS = ['easy', 'rec', 'st', 'hard', 'mp', 'vert'];
W.forEach((w, wi) => { if (wi < 9) return; for (let d = 0; d < 7; d++) {
  const a = day(wi, d, {}), b = day(wi, d, ON), at = `week ${wi + 1}, day ${d + 1}`;
  assert.deepStrictEqual(b.map(r => r.k), a.map(r => r.k), at + ': same sessions, same order, same keys');
  a.forEach((r, i) => { const x = r.x, y = b[i].x;
    if (x.race) assert(y.race && /running is paused/i.test(y.d), at + ': a race stays, with a warning');
    else if (RUNS.includes(x.z) && !/^(Walk|Hilly walk)/.test(x.t)) assert(y.z === 'swim' && !y.run && !y.key && !y.long && !y.then, `${at}: ${x.t} -> ${y.t}`);
    else assert.deepStrictEqual(y, x, `${at}: ${x.t} is not a run and stays`); });
} });

// Only from the day it is paused to the day before it starts again.
const off = { noRun: [{ from: '2026-12-28', to: '2026-12-30' }] };
assert.deepStrictEqual(day(8, 6, ON), day(8, 6, {}), 'the days before the pause are untouched');
assert.deepStrictEqual(names(9, 2, off)[0], 'Swim 30 min', 'the paused days keep their swims');
OV.set({}); assert(!OV.noRunOn(dayDate(9, 0)), 'running is on by default');
OV.set(ON); assert(OV.noRunOn(dayDate(9, 0)) && OV.noRunOn(dayDate(30, 0)) && !OV.noRunOn(dayDate(8, 6)));

// The button: pause from today, start again from today, both in one day leaves nothing, a second pause keeps the first.
const t = (l, s) => JSON.parse(JSON.stringify(OV.noRunToggle(l, s)));
assert.deepStrictEqual(t(undefined, '2026-12-28'), [{ from: '2026-12-28', to: '' }]);
assert.deepStrictEqual(t(ON.noRun, '2027-01-04'), [{ from: '2026-12-28', to: '2027-01-03' }]);
assert.deepStrictEqual(t(ON.noRun, '2026-12-28'), []);
assert.strictEqual(t(off.noRun, '2027-02-01').length, 2);
assert.strictEqual(ON.noRun[0].to, '', 'the saved state is not changed in place');

// His skips and moves still win.
assert.deepStrictEqual(names(9, 1, { ...ON, skips: { 'w10-1-0': 'Holiday' } }), []);
assert.deepStrictEqual(names(9, 5, { ...ON, moves: { 'w10-0-0': '2027-01-02' } })[0], 'Swim 30 min', 'a run moved onto a paused day is a swim there');

/* Back after a pause: missed runs are gone, the first week is run-walks on Monday, Wednesday and Friday, then a
   weekly limit in minutes grows by about 8 km a week (15% above 35 km) until the plan fits under it. */
const isRun = x => RUNS.includes(x.z) && !/^(Walk|Hilly walk)/.test(x.t);
const runsOf = (wi, st) => [0, 1, 2, 3, 4, 5, 6].flatMap(d => day(wi, d, st).filter(r => !r.skip && !r.out && isRun(r.x)).map(r => ({ ...r.x, on: d })));
const mins = (wi, st) => runsOf(wi, st).reduce((a, x) => a + x.m, 0);
const runKm = { 5: { km: 12, min: 90 }, 6: { km: 11, min: 80 }, 7: { km: 10, min: 70 }, 8: { km: 11, min: 80 } };
for (const to of ['2027-01-03', '2027-01-10', '2027-01-24']) {
  const st = { noRun: [{ from: '2026-12-28', to }], runKm }, first = OV.wd(OV.fromIso(to))[0] + 1;
  const wk1 = runsOf(first, st);
  assert.deepStrictEqual(wk1.map(x => x.on), [0, 2, 4], `${to}: three runs in the first week back, a day between them`);
  assert(wk1.every(x => /^Run-walk/.test(x.t) && x.m <= 25 && x.run), `${to}: short run-walks, with steps for the watch: ` + wk1.map(x => x.t).join(' | '));
  let prev = mins(first, st), full = 0;
  for (let i = first + 1; i < first + 12 && !W[i].race; i++) {
    const m = mins(i, st), plan = mins(i, {}), at = `back after ${to}, week ${i + 1}`;
    assert(m <= plan, at + ': never more than the plan');
    if (m > prev) assert(m - prev <= 65 || m / prev <= 1.18, `${at}: ${prev} -> ${m} min is too big a step`);
    if (m < plan) assert(runsOf(i, st).every(x => x.z === 'easy' && !x.key && !x.run), at + ': only easy runs while it builds up');
    else { full = full || i + 1; assert.deepStrictEqual(day(i, 0, st), day(i, 0, {}), at + ': the plan as written once it fits'); }
    prev = Math.max(prev, m);
  }
  assert(full, `${to}: the plan is reached again`);
}
// Strength does not change while running builds up.
assert.deepStrictEqual(day(11, 2, { noRun: [{ from: '2026-12-28', to: '2027-01-03' }], runKm }).filter(r => r.x.z === 'gym'), day(11, 2, {}).filter(r => r.x.z === 'gym'));
// A few days off is not a comeback, and from a high load a week off costs less than from a low one.
assert.deepStrictEqual(day(20, 0, { noRun: [{ from: '2027-03-10', to: '2027-03-12' }], runKm }), day(20, 0, {}), 'three days off: straight back to the plan');
const high = { 16: { min: 380 }, 17: { min: 400 }, 18: { min: 330 }, 19: { min: 420 } };
assert(mins(21, { noRun: [{ from: '2027-03-15', to: '2027-03-21' }], runKm: high }) > 250, 'one week off at 55 km a week does not mean starting from zero');

// Missed: a past session with no tick, no skip and no move. Rest is never missed, today is not over yet.
const M = (r, date, checks) => OV.missed(r, date, '2026-12-28', checks || {});
const row = { k: 'w9-4-0', x: { z: 'easy' } };
assert(M(row, '2026-12-25') && !M(row, '2026-12-28') && !M(row, '2026-12-29'));
assert(!M(row, '2026-12-25', { 'w9-4-0': true }) && !M({ ...row, skip: 'Holiday' }, '2026-12-25') && !M({ ...row, out: '2026-12-26' }, '2026-12-25'));
assert(!M({ k: 'x', x: { z: 'rest' } }, '2026-12-25'));
console.log('pause running: ok');
