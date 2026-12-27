// node time/check.js — trip building, stats and the planner on made-up marks with hand-worked answers.
const T = require('./trips.js');
const assert = require('assert');
const M = 60e3, d = Date.parse('2026-10-28T05:00:00Z'); // 07:00 Sofia
let n = 0;
const mk = (min, mark, x = {}) => ({ id: 'm' + (++n), at: d + min * M, mark, what: '', place: '', end: 0, ...x });

// 1. Full trip: ready 07:00, out 07:20 (heat), nursery 07:32–07:40, gym 07:55–09:25, back 09:45
let marks = [mk(0, 'ready', { what: 'Nursery drop-off' }), mk(20, 'out'), mk(32, 'in', { place: 'Nursery' }), mk(40, 'off', { place: 'Nursery' }),
  mk(55, 'in', { place: 'Gym' }), mk(145, 'off', { place: 'Gym' }), mk(165, 'back')];
let t = T.build(marks, d + 200 * M);
assert.equal(t.length, 1);
assert.equal(t[0].what, 'Nursery drop-off → Gym');
assert.deepEqual(t[0].legs.map(l => Object.fromEntries(Object.entries(l.parts).map(([k, v]) => [k, v / M]))),
  [{ ready: 20, travel: 12, arrive: 32, there: 8, total: 40 }, { travel: 15, arrive: 15, there: 90, home: 20, total: 125 }]);
assert.deepEqual(Object.fromEntries(Object.entries(t[0].parts).map(([k, v]) => [k, v / M])), { ready: 20, travel: 12, home: 20, total: 165 });

// 2. No menu tap: the place names it; afternoon nursery = pick-up. Duplicate out keeps the first.
n = 100;
marks = [mk(540, 'out'), mk(542, 'out'), mk(555, 'in', { place: 'Nursery' }), mk(565, 'off', { place: 'Nursery' }), mk(580, 'back')];
t = T.build(marks, d + 700 * M);
assert.equal(t[0].what, 'Nursery pick-up');
assert.equal(t[0].parts.travel / M, 15);
assert.equal(t[0].parts.total / M, 40);

// 3. Shop inside the 500 m ring: ready + back only. A stray back opens nothing. A second ready corrects the name.
marks = [mk(0, 'back'), mk(10, 'ready', { what: 'Gym' }), mk(11, 'ready', { what: 'Shop' }), mk(25, 'back')];
t = T.build(marks, d + 100 * M);
assert.equal(t.length, 1);
assert.equal(t[0].what, 'Shop');
assert.equal(t[0].start, d + 10 * M);
assert.equal(t[0].parts.total / M, 15);

// 4. Ready after leaving opens a new trip; 12 h of silence closes; an open trip is "open", an old one "unfinished".
marks = [mk(0, 'out'), mk(30, 'ready', { what: 'Friends' }), mk(800, 'ready', { what: 'Run' })];
t = T.build(marks, d + 805 * M);
assert.equal(t.length, 3);
assert.ok(t[0].open && t[0].what === 'Run');
assert.ok(t[1].unfinished && t[1].what === 'Friends');

// 5. Manual trip + stats + planner. Gym travel 20, 25, 30, 22 → median 22, plan (80th) 30; ready 10, 15, 40, 12 → plan 40.
n = 200;
marks = [mk(-3000, 'manual', { what: 'Gym', end: d - 3000 * M + 105 * M })];
[[10, 20], [15, 25], [40, 30], [12, 22]].forEach(([r, tr], i) => {
  const b = 1440 * (i + 1);
  marks.push(mk(b, 'ready', { what: 'Gym' }), mk(b + r, 'out'), mk(b + r + tr, 'in', { place: 'Gym' }), mk(b + r + tr + 90, 'off', { place: 'Gym' }), mk(b + r + 2 * tr + 90, 'back'));
});
const marks5 = marks.slice();
t = T.build(marks, d + 9000 * M);
const s = T.stats(t).Gym;
assert.equal(s.n, 5);
assert.equal(s.parts.travel.med / M, 22);
assert.equal(s.parts.travel.plan / M, 30);
assert.equal(s.parts.ready.plan / M, 40);
const at = Date.parse('2026-11-05T16:00:00Z');
const p = T.plan(s, at);
assert.equal((at - p.leaveBy) / M, 30);
assert.equal((at - p.startBy) / M, 70);
// under 3 trips: the longest
assert.equal(T.stats(T.build(marks.slice(0, 6), d + 9000 * M)).Gym.parts.ready.plan / M, 10);

// 6. GPS: home + gym visits, a ready tap at home. Home visit ends = out, next home visit starts = back. Heat marks inside GPS time drop.
const places = [{ name: 'Home', lat: 42.1354, lon: 24.7453, r: 150 }, { name: 'Gym', lat: 42.15, lon: 24.76, r: 150 }];
const vis = [{ id: 'v1', start: d - 600 * M, end: d + 30 * M, lat: 42.1355, lon: 24.7452 }, { id: 'v2', start: d + 50 * M, end: d + 140 * M, lat: 42.1501, lon: 24.7601 },
  { id: 'v3', start: d + 160 * M, end: 0, lat: 42.1354, lon: 24.7454 }, { id: 'v4', start: d + 400 * M, end: d + 420 * M, lat: 42.10, lon: 24.70 }];
vis[2].end = d + 390 * M;
const taps = [{ id: 't1', at: d + 10 * M, mark: 'ready', what: 'Gym', place: '', end: 0 }, { id: 'h1', at: d + 33 * M, mark: 'out', src: 'heat', what: '', place: '', end: 0 }];
const all = T.merge(taps, vis, places, null);
assert.ok(!all.some(m => m.id === 'h1'));
t = T.build(all, d + 500 * M);
// 6b. 28 Oct: Overland paused at the office (stay 13:10, its end read late at 16:42) and sent nothing from home.
// The heating automation's arrive-home at 16:35 must close the trip; a later "I'm back" tap changes nothing.
{
  const off = { name: 'Office', lat: 42.1306, lon: 24.7431, r: 150 };
  const v = [{ id: 'o1', start: d + 10 * M, end: d + 222 * M, lat: 42.1306, lon: 24.7431 }];
  const mm = T.merge([{ id: 'r', at: d - 10 * M, mark: 'ready', what: 'Office', place: '', end: 0 },
    { id: 'ho', at: d - 3 * M, mark: 'out', src: 'heat', what: '', place: '', end: 0 },
    { id: 'hb', at: d + 215 * M, mark: 'back', src: 'heat', what: '', place: '', end: 0 },
    { id: 'tap', at: d + 350 * M, mark: 'back', src: 'page', what: '', place: '', end: 0 }], v, places.concat(off), null);
  const tt = T.build(mm, d + 400 * M);
  assert.equal(tt.length, 1);
  assert.ok(!tt[0].open);
  assert.equal((tt[0].end || tt[0].back) - d, 215 * M);
}
const g = t.find(x => x.what === 'Gym');
assert.deepEqual([g.parts.ready, g.parts.travel, g.parts.there, g.parts.home, g.parts.total].map(x => x / M), [20, 20, 90, 20, 150]);
const un = t.find(x => T.UNNAMED.test(x.what));
assert.ok(un && un.what === '?42.100,24.700');
assert.ok(!T.stats(t)[un.what]);
assert.equal(T.unnamed(vis, places).length, 1);
assert.equal(T.unnamed(vis, places)[0].n, 1);

// 7. Runs from the watch. a) phone at home all day: the run is the whole trip, getting ready counted from the tap.
const home = [{ id: 'h', start: d - 600 * M, end: d + 600 * M, lat: 42.1354, lon: 24.7453 }];
const run = [{ id: '9', start: d + 100 * M, end: d + 136 * M }];
t = T.build(T.merge([{ id: 'r1', at: d + 85 * M, mark: 'ready', what: '', place: '', end: 0 }], home, places, null, run), d + 700 * M);
const rt = t.find(x => x.what === 'Run');
assert.ok(rt, 'run trip');
assert.deepEqual([rt.parts.ready, rt.parts.total].map(x => x / M), [15, 51]);
// b) phone along: GPS left home 3 min before the watch started and was back 4 min after it stopped: door to door.
const two = [{ id: 'a', start: d - 600 * M, end: d + 97 * M, lat: 42.1354, lon: 24.7453 }, { id: 'b', start: d + 140 * M, end: d + 600 * M, lat: 42.1354, lon: 24.7453 }];
t = T.build(T.merge([], two, places, null, run), d + 700 * M);
assert.equal(t.filter(x => x.what === 'Run').length, 1);
assert.equal(t.find(x => x.what === 'Run').parts.total / M, 43); // 97 → 140: includes the way home after the watch stopped
// c) a treadmill-like run inside a gym stay is left out
assert.equal(T.merge([], [{ id: 'g', start: d + 90 * M, end: d + 150 * M, lat: 42.15, lon: 24.76 }], places, null, run).filter(m => m.src === 'run').length, 0);

// d) no GPS around the run (gap in tracking), but GPS started earlier: the run is the trip
t = T.build(T.merge([], [{ id: 'old', start: d - 3000 * M, end: d - 2900 * M, lat: 42.1354, lon: 24.7453 }], places, null, run), d + 700 * M);
assert.equal(t.find(x => x.what === 'Run').parts.total / M, 36);
// e) runs from before the time log started do not count at all
assert.equal(T.merge([], [], places, null, run).length, 0);
assert.equal(T.merge([], [{ id: 'late', start: d + 500 * M, end: d + 600 * M, lat: 42.1354, lon: 24.7453 }], places, null, run).filter(m => m.src === 'run').length, 0);
assert.equal(T.merge([{ id: 'typed', at: d - 99 * M, mark: 'manual', what: 'Gym', place: '', end: d - 9 * M }], [], places, null, run).filter(m => m.src === 'run').length, 0);

// 8. The morning: ready 07:00 (tap "Nursery drop-off"), leave 07:20, nursery 07:30–07:36, run 07:40–08:20 (phone along), home 08:25.
const nur = { name: 'Nursery', lat: 42.14, lon: 24.75, r: 150 };
const pl2 = places.concat([nur]);
const mv = [{ id: 'h0', start: d - 600 * M, end: d + 20 * M, lat: 42.1354, lon: 24.7453 }, { id: 'n0', start: d + 30 * M, end: d + 36 * M, lat: 42.14, lon: 24.75 },
  { id: 'x0', start: d + 55 * M, end: d + 61 * M, lat: 42.13, lon: 24.70 }, // a chat mid-run: belongs to the run
  { id: 'h1', start: d + 85 * M, end: d + 900 * M, lat: 42.1354, lon: 24.7453 }];
t = T.build(T.merge([{ id: 'm1', at: d, mark: 'ready', what: 'Nursery drop-off', place: '', end: 0 }], mv, pl2, null, [{ id: '7', start: d + 40 * M, end: d + 80 * M }]), d + 1000 * M);
const mo = t.find(x => x.legs);
assert.equal(mo.what, 'Nursery drop-off → Run');
const L = mo.legs.map(l => [l.what, Object.fromEntries(Object.entries(l.parts).map(([k, v]) => [k, v / M]))]);
assert.deepEqual(L[0], ['Nursery drop-off', { ready: 20, travel: 10, arrive: 30, there: 6, total: 36 }]);
assert.deepEqual(L[1], ['Run', { travel: 4, arrive: 4, there: 40, home: 5, total: 49 }]);
assert.equal(mo.parts.total / M, 85);
const S = T.stats(t);
assert.ok(S['Nursery drop-off'] && S['Run'] && !S['Nursery drop-off → Run']);
// planner: be at the nursery at 07:30 → start by 07:00, leave by 07:20
const pz = T.plan(S['Nursery drop-off'], d + 30 * M);
assert.deepEqual([(pz.startBy - d) / M, (pz.leaveBy - d) / M], [0, 20]);

// 9. A 4-min unnamed stop (traffic) on the way to the gym does not split the trip
t = T.build(T.merge([], [{ id: 'q0', start: d - 600 * M, end: d, lat: 42.1354, lon: 24.7453 }, { id: 'q1', start: d + 5 * M, end: d + 9 * M, lat: 42.11, lon: 24.71 },
  { id: 'q2', start: d + 20 * M, end: d + 100 * M, lat: 42.15, lon: 24.76 }, { id: 'q3', start: d + 120 * M, end: d + 900 * M, lat: 42.1354, lon: 24.7453 }], places, null, []), d + 1000 * M);
assert.ok(t.some(x => x.what === 'Gym' && !x.legs && x.parts.total / M === 120));

// 10. Home timers: start Cooking 18:00, start Bath time 18:40 (stops cooking), stop 19:05; a trip around them is untouched.
n = 900;
marks = [mk(660, 'start', { what: 'Cooking' }), mk(700, 'start', { what: 'Bath time' }), mk(725, 'stop'), mk(800, 'ready', { what: 'Shop' }), mk(815, 'back'), mk(900, 'start', { what: 'Cooking' })];
t = T.build(marks, d + 920 * M);
const tk = t.filter(x => x.task);
assert.deepEqual(tk.map(x => [x.what, x.parts.total ? x.parts.total / M : null, !!x.open]), [['Cooking', null, true], ['Bath time', 25, false], ['Cooking', 40, false]]);
assert.equal(t.find(x => x.what === 'Shop').parts.total / M, 15);
assert.equal(T.stats(t).Cooking.n, 1);
assert.equal((d + 1100 * M - T.plan(T.stats(t)['Bath time'], d + 1100 * M).startBy) / M, 25);

// 11. This morning without GPS: tap 07:26 "Nursery drop-off", heat out 08:37, run 09:15–10:07, heat back 10:19.
const am = d + 26 * M; // 07:26
t = T.build(T.merge([{ id: 'w1', at: am, mark: 'ready', what: 'Nursery drop-off', place: '', end: 0 }, { id: 'w2', at: am + 71 * M, mark: 'out', what: '', place: '', end: 0, src: 'heat' },
  { id: 'w3', at: am + 173 * M, mark: 'back', what: '', place: '', end: 0, src: 'heat' }], [], places, null, [{ id: 'rr', start: am + 109 * M, end: am + 161 * M }]), am + 300 * M);
const wm = t.find(x => x.legs);
assert.equal(wm.what, 'Nursery drop-off → Run');
assert.deepEqual(wm.legs.map(l => [l.what, l.parts.total / M, l.parts.ready ? l.parts.ready / M : 0]), [['Nursery drop-off', 109, 71], ['Run', 64, 0]]);
assert.equal(wm.legs[1].parts.home / M, 12);

// 12. Getting ready over everything: trips with ready 10, 15, 40, 12 (gym) → median 12, plan 40. Planner falls back to it.
t = T.build(marks5, d + 9000 * M);
const ra = T.readyAll(t);
assert.deepEqual([ra.n, ra.med / M, ra.plan / M], [4, 12, 40]);
const pf = T.plan({ n: 1, parts: { travel: { med: 10 * M, plan: 10 * M } } }, d + 600 * M, ra);
assert.ok(pf.readyFromAll && (d + 600 * M - pf.startBy) / M === 50);

// 13. Today with Home not named yet and the run spot named: ready ends at the first move (08:34), the run spot folds into the run.
{
  const P = [{ name: 'Nursery', lat: 42.14, lon: 24.75, r: 150 }, { name: 'Fuel', lat: 42.12, lon: 24.73, r: 150 }, { name: 'Youth hill', lat: 42.13, lon: 24.72, r: 150 }];
  const a0 = d + 26 * M; // 07:26
  const V = [{ id: 'h', start: a0 - 22 * M, end: a0 + 68 * M, lat: 42.126, lon: 24.727 }, { id: 'n', start: a0 + 77 * M, end: a0 + 83 * M, lat: 42.14, lon: 24.75 },
    { id: 'f', start: a0 + 90 * M, end: a0 + 95 * M, lat: 42.12, lon: 24.73 }, { id: 'y1', start: a0 + 95 * M, end: a0 + 102 * M, lat: 42.13, lon: 24.72 },
    { id: 'y2', start: a0 + 160 * M, end: a0 + 163 * M, lat: 42.13, lon: 24.72 }, { id: 'y3', start: a0 + 164 * M, end: a0 + 170 * M, lat: 42.13, lon: 24.72 }];
  const tt = T.build(T.merge([{ id: 'w', at: a0, mark: 'ready', what: 'Nursery drop-off', place: '', end: 0 }, { id: 'b', at: a0 + 189 * M, mark: 'back', what: '', place: '', end: 0 }], V, P, null,
    [{ id: 'R', start: a0 + 109 * M, end: a0 + 161 * M }]), a0 + 300 * M).find(x => x.legs);
  assert.equal(tt.what, 'Nursery drop-off → Fuel → Run');
  assert.equal(tt.parts.ready / M, 68);
  assert.deepEqual(tt.legs.map(l => [l.what, Math.round(l.parts.total / M)]), [['Nursery drop-off', 83], ['Fuel', 12], ['Run', 94]]);
  assert.equal(tt.legs[0].parts.ready / M, 68);
  // there = from reaching the run spot (09:01) to the end of the stop the run ended in (10:09): warm-up included (5 Nov 2026)
  assert.ok(!tt.parts.there && tt.legs[2].parts.there / M === 68);
}

// 13b. 5 Nov 2026: nursery 09:01–09:14, the track 09:19–10:27 (watch 09:48–10:24), a stop 10:34–10:46 near it, home 10:51.
// Arrival at the track is 09:19, not the watch start; both stops read as Run, not as unnamed stops.
{
  const P = [{ name: 'Nursery', lat: 42.14, lon: 24.75, r: 150 }], a0 = d + 87 * M; // 08:27
  const V = [{ id: 'n', start: a0 + 34 * M, end: a0 + 47 * M, lat: 42.14, lon: 24.75 }, { id: 't', start: a0 + 52 * M, end: a0 + 120 * M, lat: 42.15, lon: 24.70 },
    { id: 'c', start: a0 + 127 * M, end: a0 + 139 * M, lat: 42.151, lon: 24.70 }];
  const all = T.merge([{ id: 'w', at: a0, mark: 'ready', what: 'Nursery drop-off', place: '', end: 0 }, { id: 'o', at: a0 + 26 * M, mark: 'out', what: '', place: '', end: 0 },
    { id: 'b', at: a0 + 144 * M, mark: 'back', what: '', place: '', end: 0 }], V, P, null, [{ id: 'R', start: a0 + 81 * M, end: a0 + 117 * M }]);
  assert.ok(all.filter(m => m.src === 'gps' && m.lat === 42.15).every(m => m.place === 'Run'));
  assert.ok(all.filter(m => m.src === 'gps' && m.lat === 42.151).every(m => m.place === 'Run')); // 10 min after the run
  const tt = T.build(all, a0 + 300 * M).find(x => x.legs);
  assert.equal(tt.what, 'Nursery drop-off → Run');
  const run = tt.legs[1].parts;
  assert.deepEqual([run.travel, run.there, run.home].map(x => x / M), [5, 68, 24]);
  assert.equal(T.unnamed(V, P, [{ id: 'R', start: a0 + 81 * M, end: a0 + 117 * M }]).length, 0);
}

// 13c. 31 Oct–2 Nov 2026: a weekend away. Left Sat 13:40, stayed 70 km off (two long stays), home Mon 11:59: a holiday,
// so it is not a trip at all (5 Nov 2026, "ignore holidays"); nor is a short one with a stop at a place named Holiday.
{
  const a0 = Date.parse('2026-10-31T11:40:00Z'), Hm = 60 * M;
  const V = [{ id: 'h0', start: a0 - Hm, end: a0, lat: 42.1, lon: 24.7 }, { id: 's1', start: a0 + 3 * M, end: a0 + 22 * Hm, lat: 42.6, lon: 25.4 },
    { id: 's2', start: a0 + 22 * Hm + 4 * M, end: a0 + 46 * Hm, lat: 42.61, lon: 25.4 }, { id: 'h1', start: a0 + 46 * Hm + 19 * M, end: 0, lat: 42.1, lon: 24.7 }];
  const P = [{ name: 'Home', lat: 42.1, lon: 24.7, r: 150 }];
  assert.equal(T.build(T.merge([], V, P, null, []), a0 + 50 * Hm).filter(t => !t.task).length, 0);
  // still away now: the trip is open (not "no end"), and shown until it is over
  const live = T.build(T.merge([], V.slice(0, 2).map(v => v.id === 's1' ? { ...v, end: 0 } : v), P, null, []), a0 + 20 * Hm).filter(t => !t.task);
  assert.ok(live.length === 1 && live[0].open && !live[0].unfinished);
  // a day out to a place named Holiday: dropped too; the same day to an ordinary place stays
  const day = [{ id: 'h0', start: a0 - Hm, end: a0, lat: 42.1, lon: 24.7 }, { id: 's1', start: a0 + 60 * M, end: a0 + 5 * Hm, lat: 42.6, lon: 25.4 },
    { id: 'h1', start: a0 + 6 * Hm, end: 0, lat: 42.1, lon: 24.7 }];
  assert.equal(T.build(T.merge([], day, P.concat({ name: 'Holiday', lat: 42.6, lon: 25.4, r: 150 }), null, []), a0 + 9 * Hm).length, 0);
  assert.equal(T.build(T.merge([], day, P.concat({ name: 'Friends', lat: 42.6, lon: 25.4, r: 150 }), null, []), a0 + 9 * Hm).length, 1);
}

// 14. One stay alone (unnamed home, no taps) is not a trip
assert.equal(T.build(T.merge([], [{ id: 'z', start: d, end: 0, lat: 42.126, lon: 24.727 }], [], { start: d, last: d + 60 * M, lat: 42.126, lon: 24.727 }, []), d + 200 * M).length, 0);

console.log('time check ok');

// 29 Oct 2026, real morning: drop-off tap, laps on a track read as one 54-min unnamed stay around the watch's run.
{
  const pl = [{ name: 'Home', lat: 42.1354, lon: 24.7453, r: 150 }, { name: 'Gym', lat: 42.15, lon: 24.76, r: 150 }];
  const vis = [{ id: 'h1', start: d - 600 * M, end: d + 38 * M, lat: 42.1354, lon: 24.7453 },
    { id: 'tr', start: d + 55 * M, end: d + 109 * M, lat: 42.1517, lon: 24.7183 },     // the track, unnamed
    { id: 'h2', start: d + 129 * M, end: 0, lat: 42.1354, lon: 24.7453 }];
  const runs = [{ id: 'r', start: d + 68 * M, end: d + 105 * M }];
  const tr = T.build(T.merge([{ id: 'x', at: d, mark: 'ready', what: 'Nursery drop-off', place: '', end: 0 }], vis, pl, null, runs), d + 1000 * M);
  assert.equal(tr.length, 1);
  assert.equal(tr[0].what, 'Nursery drop-off → Run');                 // no unnamed leg, the run is back
  assert.deepEqual(tr[0].legs.map(l => l.parts.total / M), [55, 74]);    // drop-off until you reach the track; the run (warm-up included) home
  assert.ok(T.stats(tr).Run && T.stats(tr)['Nursery drop-off'] && !T.stats(tr)['Nursery drop-off → Run']); // legs count, the chain does not
  // a chain with an unnamed stop in it is not its own activity in the stats
  assert.ok(!T.stats([{ what: 'Run → ?42.1,24.7', parts: { total: 1 }, legs: [] }])['Run → ?42.1,24.7']);
}
console.log('track check ok');

// 29 Oct 2026, again after the place named Run was deleted (5 Nov 2026: it had caught the drop-off stop): the 8-min stop
// before the track is a short unnamed stop, so it is not a leg; the run counts from reaching the track, warm-up included.
{
  const pl = [{ name: 'Home', lat: 42.1354, lon: 24.7453, r: 150 }];
  const vis = [{ id: 'h1', start: d - 600 * M, end: d + 38 * M, lat: 42.1354, lon: 24.7453 },
    { id: 'rs', start: d + 42 * M, end: d + 50 * M, lat: 42.1459, lon: 24.7274 },
    { id: 'tr', start: d + 55 * M, end: d + 109 * M, lat: 42.1517, lon: 24.7183 },
    { id: 'h2', start: d + 129 * M, end: 0, lat: 42.1354, lon: 24.7453 }];
  const tr = T.build(T.merge([{ id: 'x', at: d, mark: 'ready', what: 'Nursery drop-off', place: '', end: 0 }], vis, pl, null,
    [{ id: 'r', start: d + 68 * M, end: d + 105 * M }]), d + 1000 * M);
  const run = tr[0].legs.find(l => l.what === 'Run');
  assert.equal(tr[0].what, 'Nursery drop-off → Run');
  assert.equal(run.parts.there / M, 54);
  assert.deepEqual(tr[0].legs.map(l => l.parts.total / M), [55, 74]);
}
console.log('run spot check ok');

// Ignore: a stop saved as "Ignored" makes no marks and is not asked about; a stop during a run is not asked about.
{
  const pl = [{ name: 'Home', lat: 42.1354, lon: 24.7453, r: 150 }, { name: 'Ignored', lat: 42.14, lon: 24.73, r: 60 }];
  const vis = [{ id: 'i', start: d, end: d + 20 * M, lat: 42.14, lon: 24.73 }, { id: 'u', start: d + 60 * M, end: d + 80 * M, lat: 42.16, lon: 24.70 }];
  assert.equal(T.visitMarks(vis, pl).filter(m => m.id.startsWith('i')).length, 0);
  assert.equal(T.unnamed(vis, pl).length, 1);
  assert.equal(T.unnamed(vis, pl, [{ start: d + 50 * M, end: d + 90 * M }]).length, 0);
}
console.log('ignore check ok');

// Drive-by: heating arrive 17:19 + leave 17:26 while passing home, GPS at the office until 17:34 → both dropped.
{
  const pl = [{ name: 'Home', lat: 42.1257, lon: 24.7274, r: 150 }, { name: 'Office', lat: 42.1305, lon: 24.7431, r: 150 }, { name: 'Nursery', lat: 42.1471, lon: 24.7290, r: 150 }];
  const t0 = Date.parse('2026-10-30T12:29:00Z'); // 14:29 Sofia
  const hm = [{ id: 'h1', at: t0, mark: 'out', what: '', place: '', end: 0, src: 'heat' },
    { id: 'h2', at: t0 + 170 * M, mark: 'back', what: '', place: '', end: 0, src: 'heat' },
    { id: 'h3', at: t0 + 177 * M, mark: 'out', what: '', place: '', end: 0, src: 'heat' },
    { id: 'h4', at: t0 + 319 * M, mark: 'back', what: '', place: '', end: 0, src: 'heat' }];
  const vs = [{ id: 'o', start: t0 + 2 * M, end: t0 + 185 * M, lat: 42.1305, lon: 24.7431 },
    { id: 'n', start: t0 + 187 * M, end: t0 + 206 * M, lat: 42.1471, lon: 24.7290 }];
  const tr = T.build(T.merge(hm, vs, pl, null), t0 + 400 * M);
  assert.equal(tr.length, 1, 'one trip: office then pick-up, no stop at home');
  assert.equal(tr[0].what, 'Office → Nursery pick-up');
  // A real quick stop at home (GPS has it) stays.
  const vs2 = vs.concat([{ id: 'hm', start: t0 + 171 * M, end: t0 + 176 * M, lat: 42.1257, lon: 24.7274 }]);
  assert.equal(T.build(T.merge(hm, vs2, pl, null), t0 + 400 * M).length, 2);
}
console.log('drive-by check ok');

/* 27 Dec 2026: "fix the time records". The phone sends few points, so a leave was read minutes late (home: the heating
   knew the real time) or as "2 min before the next place", whatever the distance. Made-up places and times. */
{
  const at = min => d + min * M, H0 = { lat: 42.5, lon: 25.1 }, km = k => ({ lat: 42.5 + k / 111.195, lon: 25.1 });
  const pl = [{ name: 'Home', ...H0, r: 150 }, { name: 'Gym', ...km(9), r: 150 }];
  const st = (id, a, b, p) => ({ id, start: at(a), end: b === null ? 0 : at(b), ...p });
  const heat = (min, mark) => ({ id: 'q' + min + mark, at: at(min), mark, what: '', place: '', end: 0, src: 'heat' });
  const run = (marks, vis, cur) => T.build(T.merge(marks, vis, pl, cur || null, []), at(3000));
  const mins = t => Object.fromEntries(Object.entries(t.parts).map(([k, v]) => [k, Math.round(v / M)]));

  // Left 07:00, 500 m from home 09:30 by the heating (home 4 min later); GPS: left 07:18, gym 07:20 to "09:43", home 09:45.
  // Way home over 9 km = 7.5 + 1.5 x 9 = 21 min before getting home, not 2 min.
  const day = [st('a', -600, 18, H0), st('b', 20, 163, km(9)), st('c', 165, null, H0)];
  let t = run([heat(0, 'out'), heat(150, 'back')], day);
  assert.equal(t.length, 1);
  assert.deepEqual([t[0].start, t[0].end], [at(0), at(154)], 'leave and arrive come from the heating');
  assert.deepEqual(mins(t[0]), { travel: 20, arrive: 20, there: 113, home: 21, total: 154 });
  assert.ok(t[0].marks.find(m => m.mark === 'off').est, 'an estimated leave says so');

  // GPS saw it first: GPS stays. A gap that is not the 2-min guess is measured: it stays too.
  t = run([heat(5, 'out')], [st('a', -600, 0, H0), st('b', 25, 100, km(9)), st('c', 112, null, H0)]);
  assert.deepEqual(mins(t[0]), { travel: 25, arrive: 25, there: 75, home: 12, total: 112 });
  assert.ok(!t[0].marks.some(m => m.est));

  // A short stop never ends before 3 min in, whatever the estimate says.
  t = run([], [st('a', -600, 0, H0), st('b', 20, 26, km(9)), st('c', 28, null, H0)]);
  assert.equal(mins(t[0]).there, 3);

  // A stop near home between the heating's arrive and GPS home (a shop round the corner) is kept: home starts after it.
  t = run([heat(0, 'out'), heat(60, 'back')], [st('a', -600, 0, H0), st('b', 20, 40, km(9)), st('s', 65, 85, km(.3)), st('c', 90, null, H0)]);
  assert.equal(t[0].end, at(90));

  // GPS drifts 240 m for a night while the heating says home: no trip. The morning's trip stands alone.
  const night = [st('a', -300, 0, H0), st('n', 9, 900, km(.24)), st('b', 920, 1000, km(9)), st('c', 1020, null, H0)];
  t = run([heat(-300, 'back'), heat(902, 'out'), heat(1018, 'back')], night);
  assert.equal(t.length, 1, 'one trip, not one of 17 hours');
  assert.deepEqual([t[0].start, t[0].end], [at(900), at(1020)]);
  // The same stay with the heating saying away is a real stop.
  t = run([heat(1, 'out'), heat(1018, 'back')], night);
  assert.ok(t[0].visits.some(v => T.UNNAMED.test(v.place)));

  // Hundreds of km (a flight) is far outside the trips the estimate was fitted on: left alone.
  t = run([], [st('a', -600, 0, H0), st('b', 20, 598, km(900)), st('c', 600, null, H0)]);
  assert.ok(!t[0].marks.some(m => m.est));

  // The stay going on now also ends the one before it with an estimate; the input is never changed.
  const vis = [st('a', -600, 0, H0), st('b', 20, 148, km(9))], copy = JSON.stringify(vis);
  t = run([], vis, { start: at(150), last: at(200), ...H0 });
  assert.equal(mins(t[0]).home, 21);
  assert.equal(JSON.stringify(vis), copy);
}
console.log('real leave check ok');
