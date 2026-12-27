/* Skip, move and away days: training/overrides.js. Run: node training/overrides-check.js */
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const ctx = vm.createContext({ localStorage: { getItem: () => null } });
for (const f of ['plan.js', '../holidays/holidays-data.js', '../shared/travel.js', 'overrides.js'])
  vm.runInContext(fs.readFileSync(__dirname + '/' + f, 'utf8'), ctx);
const { W, OV } = vm.runInContext('({W,OV})', ctx);
const t = (wi, d, st) => { OV.set(st); return OV.day(wi, d).map(r => (r.skip ? 'skip:' : r.out ? 'out:' : r.from ? 'in:' : '') + r.x.t); };

// Week 2 Monday (2 Nov 2026): easy run, the 2k row test, yoga. No broad jump anywhere.
assert(!W.flatMap(w => w.days.flat()).some(x => /broad jump/i.test(x.t + x.d)), 'broad jump is gone');
const base = t(1, 0, {});
assert.strictEqual(base.slice(0, 2).join(' | '), 'Test: 2k row | Easy run 30 min', 'gym and tests first, as his mornings go');

// Skip: stays on its day, marked, with the reason.
let s = t(1, 0, { skips: { 'w2-0-1': 'Holiday' } });
assert(s.includes('skip:Test: 2k row'), 'skipped, marked: ' + s.join(' | '));

// Move: leaves Monday, joins Wednesday before the evening yoga.
s = t(1, 0, { moves: { 'w2-0-1': '2026-11-04' } });
assert(s.includes('out:Test: 2k row'), 'moved out: ' + s.join(' | '));
const wed = t(1, 2, { moves: { 'w2-0-1': '2026-11-04' } });
assert(wed.includes('in:Test: 2k row') && /^PM yoga/.test(wed[wed.length - 1]), 'moved in, before the yoga');

// A moved-in session takes its natural place (8 Nov 2026): this week's real moves, Thursday 12 Nov.
const thu12 = t(2, 3, { moves: { 'w3-0-0': '2026-11-12', 'w3-0-1': '2026-11-12', 'w3-3-0': '2026-11-11' } }).filter(x => !/^out:/.test(x));
assert(/Gym A|Core/.test(thu12[0]), 'gym first, as his morning goes: ' + thu12.join(' | '));
assert(thu12.findIndex(x => /Sub-threshold/.test(x)) > 0, 'then the run');
assert(/^PM yoga/.test(thu12[thu12.length - 1]), 'the evening yoga stays last');


// Away 2–4 Nov: runs stay, gym becomes bodyweight, the test moves to the first gym day back (Thu 5 Nov, core).
const away = { away: [{ from: '2026-11-02', to: '2026-11-04', n: 'Away' }] };
s = t(1, 0, away);
assert(s.includes('Easy run 30 min') && s.includes('out:Test: 2k row'), 'run stays, test leaves: ' + s.join(' | '));
const thu = t(1, 3, away);
assert(thu.includes('in:Test: 2k row'), 'test lands on Thursday: ' + thu.join(' | '));
// Gym A on an away Monday (week 3, 9 Nov) becomes the hotel version.
const aw3 = { away: [{ from: '2026-11-09', to: '2026-11-09' }] };
assert(t(2, 0, aw3).some(x => /^Hotel legs/.test(x)), 'Gym A away is bodyweight');

// An explicit move wins over the automatic one; a skip wins over both.
assert(t(1, 4, { ...away, moves: { 'w2-0-1': '2026-11-06' } }).includes('in:Test: 2k row'));
assert(!t(1, 3, { ...away, skips: { 'w2-0-1': 'Holiday' } }).includes('in:Test: 2k row'));
// From week 9 (21 Dec 2026) the run comes before the gym, which is after the last meeting.
const w9 = t(8, 1, {}), w11 = t(10, 0, {});
assert.deepStrictEqual([w9[0], w9[1]], ['Easy run 30 min', 'Gym B: upper body'], 'run first, then gym: ' + w9.join(' | '));
assert(/Sub-threshold/.test(w11[0]) && /Gym A/.test(w11[1]), 'the hard run before the legs: ' + w11.join(' | '));
console.log('overrides check ok');

// Only a trip he has committed to changes a workout (27 Dec 2026, Georgi: "this trip was not committed to").
{
  let saved = null;
  const c = vm.createContext({ localStorage: { getItem: k => k === 'lifehub-holidays' ? saved : null } });
  for (const f of ['plan.js', '../holidays/holidays-data.js', '../shared/travel.js', 'overrides.js'])
    vm.runInContext(fs.readFileSync(__dirname + '/' + f, 'utf8'), c);
  const { W, OV, Travel, H_list, dayDate } = vm.runInContext('({W,OV,Travel,H_list,dayDate})', c);
  const day = (wi, d) => OV.day(wi, d).map(r => r.x.t);
  OV.set({});
  assert.strictEqual(H_list().find(x => x.id === 's2').status, 'Idea');
  assert(day(15, 6).includes('Hybrid session C2'), 'an idea for a weekend away leaves Sunday 14 Feb alone: ' + day(15, 6).join(' | '));
  assert.strictEqual(Travel.week(15, W[15]).trip, undefined, 'and the week does not talk about a trip');
  for (const status of ['Booked', 'Done']) {
    saved = JSON.stringify({ trips: { s2: { status } } });
    assert(day(15, 6).includes('Hotel circuit (away)'), status + ' counts');
  }
  saved = JSON.stringify({ trips: { s2: { status: 'Idea' } } });
  assert(day(15, 6).includes('Hybrid session C2'), 'back to an idea: back to the normal workout');
  OV.set({ away: [{ from: '2027-02-14', to: '2027-02-14' }] });
  assert(day(15, 6).includes('Hotel circuit (away)'), 'away days he adds on the Training page always count');

  // The written plan itself may only speak of a trip or a hotel in a week with a committed trip (from week 9).
  saved = null; OV.set({});
  W.forEach((w, i) => {
    if (i < 8 || [0, 1, 2, 3, 4, 5, 6].some(d => Travel.tripOn(dayDate(i, d)))) return;
    const txt = [w.title, w.why, ...w.days.flat().map(x => x.t + ' ' + x.d)].filter(Boolean).join('\n');
    assert(!/\btrip\b|hotel/i.test(txt), `week ${i + 1} (${w.title}) is written around a trip that is not booked`);
  });
}
console.log('committed trips only: ok');
