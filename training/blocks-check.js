/* The plan against the blocks in his week (27 Dec 2026), from week 10: strength has a block on Monday,
   Wednesday and Thursday afternoon, Tuesday and Friday afternoons are for the photography business, yoga
   follows the strength block. Run: node training/blocks-check.js */
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const ctx = vm.createContext({ localStorage: { getItem: () => null } });
vm.runInContext(fs.readFileSync(__dirname + '/plan.js', 'utf8'), ctx);
const { W } = vm.runInContext('({W})', ctx);
const strength = x => x.z === 'gym' || x.z === 'test';
const from = 9;                                      // week 10

W.forEach((w, i) => {
  if (i < from) return;
  [[1, 'Tuesday'], [4, 'Friday']].forEach(([d, n]) => assert.deepStrictEqual([...w.days[d].filter(strength).map(x => x.t)], [],
    `week ${i + 1}: ${n} has no strength block`));
  [0, 2, 3].forEach(d => { const m = w.days[d].filter(strength).reduce((a, x) => a + x.m, 0);
    assert(m <= 60, `week ${i + 1}, day ${d + 1}: ${m} min of strength is more than the block holds with the way there and back`); });
  w.days.forEach((xs, d) => { const y = xs.filter(x => x.z === 'yoga');
    assert(y.length === 1 && xs[xs.length - 1] === y[0], `week ${i + 1}, day ${d + 1}: one yoga, last`);
    assert(y[0].m <= 30, `week ${i + 1}, day ${d + 1}: yoga of ${y[0].m} min ends before family time`); });
  // A lighter week keeps its own gentle yoga, also on a Gym B day.
  if (!w.light && w.days[2].some(x => x.g === 'B')) assert.strictEqual(w.days[2].find(x => x.z === 'yoga').slot, 'gymB', `week ${i + 1}: the yoga follows Gym B to Wednesday`);
});
const count = (f, a, b) => W.slice(a, b).flatMap(w => w.days.flat()).filter(f).length;
assert.strictEqual(count(x => x.g === 'B', from), 19, 'every Gym B is still in the plan');
assert.strictEqual(count(strength, from), 69, 'no strength session or test is lost by the move');
assert(W[8].days[1].some(x => x.g === 'B'), 'week 9 is done and stays as it was');
const texts = W.flatMap(w => w.days.flat()).map(x => x.d).join('\n');
assert(!/from 15:00|this one is before bed/.test(texts), 'no session names the old times');
console.log('the plan fits the blocks: ok');
