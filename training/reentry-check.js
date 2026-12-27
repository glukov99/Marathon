/* Re-entry after the December gap (21 Dec 2026) and the new day: run in the morning, gym or yoga
   after the last meeting. Georgi ran 11 km a week over the four weeks before, against 41-47 planned, so weeks
   9-16 climb back from about 22 km instead of carrying on at 45. Run: node training/reentry-check.js */
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const ctx = vm.createContext({ localStorage: { getItem: () => null } });
vm.runInContext(fs.readFileSync(__dirname + '/plan.js', 'utf8'), ctx);
const { W } = vm.runInContext('({W})', ctx);
const km = i => parseFloat(String(W[i].km).replace('~', ''));
const runs = i => W[i].days.flat().filter(x => ['easy', 'rec', 'st', 'hard', 'mp', 'vert'].includes(x.z));
const long = i => Math.max(0, ...W[i].days.flat().filter(x => x.long).map(x => x.m));
const R = [8, 9, 10, 11, 12, 13, 14, 15];            // weeks 9-16, 21 Dec to 14 Feb

assert(km(8) >= 20 && km(8) <= 26, 'week 9 restarts at 20-26 km, not ' + W[8].km);
assert(W[8].days[0].every(x => x.z === 'rest' || x.z === 'yoga'), 'Monday 21 Dec is gone: no session left on it');
[8, 9].forEach(i => assert(!W[i].days.flat().some(x => x.key), `week ${i + 1} has no hard session`));
assert(W[10].days.flat().some(x => x.z === 'st'), 'sub-threshold is back in week 11');
R.slice(1).forEach(i => {
  if (W[i].light && i > 9) return;                    // a lighter week only goes down
  const prev = Math.max(...[i - 1, i - 2, i - 3].filter(j => j >= 8).map(km)), up = km(i) - prev;
  assert(up <= 8, `week ${i + 1}: +${up} km in a week is more than 8`);
  if (prev >= 35) assert(up / prev <= 0.15, `week ${i + 1}: +${Math.round(up / prev * 100)}% over ${prev} km`);
  const pl = Math.max(...[i - 1, i - 2, i - 3].filter(j => j >= 8).map(long));
  assert(long(i) - pl <= 20, `week ${i + 1}: the long run grows ${long(i) - pl} min`);
});
assert((km(16) - km(15)) / km(15) <= 0.15, `the marathon block starts within 15% of week 16 (${W[15].km} -> ${W[16].km})`);
assert(165 - long(15) <= 20, 'week 16 long run leads into the 165 min of week 17');
[8, 9, 10].forEach(i => runs(i).filter(x => x.z === 'easy').forEach(x =>
  assert(/7:00\/km/.test(x.d), `week ${i + 1} "${x.t}" carries the pace floor: his easy runs had drifted to marathon pace`)));

const texts = W.flatMap(w => w.days.flat()).map(x => x.t + ' ' + x.d).join('\n');
assert(!/before drop-off/.test(texts), 'no session is set before the nursery drop-off any more');
W.flatMap(w => w.days.flat()).filter(x => x.g === 'A' || x.g === 'B').forEach(x =>
  assert(/in the afternoon strength block/.test(x.d), `"${x.t}" says when it happens: ${x.d}`));
// garmin_push.py gives a run with one of these words no heart-rate target, so an easy re-entry run must not use them.
[8, 9, 10].forEach(i => runs(i).filter(x => x.z === 'easy').forEach(x =>
  assert(!/hike|trail|hill|course|kit|headlamp|explore|section/i.test(x.d + ' ' + x.t), `week ${i + 1} "${x.t}" keeps its HR cap on the watch: ${x.d}`)));
// Gym B moved from Tuesday to Wednesday on 27 Dec 2026: Tuesday afternoon went to the photography business.
W.forEach((w, i) => { if (i < 9) return; const a = w.days[0].some(x => x.g === 'A'), b = w.days[2].some(x => x.g === 'B');
  if (w.days.flat().some(x => x.g === 'A') && w.days.flat().some(x => x.g === 'B') && w.days[0].some(x => x.key))
    assert(a && b, `week ${i + 1}: legs on the hard Monday, upper body on Wednesday`); });
console.log('re-entry weeks and the new day: ok');
