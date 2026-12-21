/* The season graph on the home page: planned km per week, and the km he really ran (21 Dec 2026).
   Made-up state, no network. Run: node season-check.js */
const assert = require('assert'), fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(__dirname + '/index.html', 'utf8');
const a = html.indexOf('let RUNKM=null;'), b = html.indexOf('\nseason();', a);
assert(a > 0 && b > a, 'RUNKM and season() are in index.html');
function draw(state, today, fresh) {
  const out = {}, ctx = vm.createContext({ localStorage: { getItem: () => null },
    document: { getElementById: () => ({ set innerHTML(v) { out.h = v; } }) } });
  vm.runInContext(fs.readFileSync(__dirname + '/training/plan.js', 'utf8'), ctx);
  vm.runInContext(`const t0=new Date(${today.getTime()});const tGet=()=>(${JSON.stringify(state)});` + html.slice(a, b) + `;RUNKM=${JSON.stringify(fresh || null)};season();`, ctx);
  return out.h;
}
const day = new Date(2026, 11, 22);                  // Tue 22 Dec 2026, week 9
const done = { runKm: { 0: { km: 31, min: 233 }, 1: { km: 43.7, min: 300 }, 2: { km: 5, min: 28 }, 7: { km: 0, min: 0 }, 8: { km: 5.2, min: 37 } } };
const h = draw(done, day), dots = s => (s.match(/class="dn"/g) || []).length;
assert.strictEqual(dots(h), 5, 'one mark for each week with a saved figure, a zero week included');
assert(/Done/.test(h), 'the legend names the real line');
assert(/5\.2 of \d+ km/.test(h), 'this week reads "done of planned": ' + (h.match(/This week[^<]*<b>[^<]*<\/b>/) || [''])[0]);
const y = k => +h.match(new RegExp(`class="dn" data-w="${k}" cx="[\\d.]+" cy="([\\d.]+)"`))[1];
assert(y(1) < y(0) && y(0) < y(2) && y(2) < y(7), 'more km sits higher; a zero week sits on the floor');
const later = draw({ runKm: Object.assign({ 20: { km: 99, min: 1 } }, done.runKm) }, day);
assert.strictEqual(dots(later), 5, 'a figure for a week that has not come yet is not drawn');
assert.strictEqual(dots(draw({}, day)), 0, 'nothing synced: the planned graph alone, as before');
assert(/This week: <b>\d+ km<\/b>/.test(draw({}, day)), 'and the old line under it');

// Growth is measured against what he ran, not against weeks he missed; red only past 15% AND 8 km (the re-entry rule).
const real = { runKm: { 5: { km: 10 }, 6: { km: 21.1 }, 7: { km: 0 }, 8: { km: 0 } } }, g = draw(real, day);
assert(/This week: <b>0 of 22 km<\/b> <span>\+4%/.test(g), 'week 9: 22 against 21.1 run: ' + g.match(/This week.{0,90}/)[0]);
assert(/Next: <b>28 km<\/b> <span>\+27%/.test(g), 'week 10: 6 km more is not a red jump: ' + g.match(/Next.{0,90}/)[0]);

// Fresh activities win over the copy saved by the Training page.
assert.strictEqual(dots(draw({}, day, { 0: { km: 31 }, 1: { km: 40 } })), 2, 'fresh km are drawn with nothing saved');
const ctx = vm.createContext({ localStorage: { getItem: () => null } });
vm.runInContext(fs.readFileSync(__dirname + '/training/plan.js', 'utf8'), ctx);
const weekKm = vm.runInContext('weekKm', ctx);
const wkm = JSON.parse(JSON.stringify(weekKm([
  { type: 'Run', date: '2026-10-26T09:10', distance: 5000, moving_time: 2040 },
  { type: 'TrailRun', date: '2026-11-01T10:00', distance: 6040, moving_time: 3000 },   // Sunday, still week 1
  { type: 'Run', date: '2026-11-02T17:32', distance: 5700, moving_time: 2220 },
  { type: 'Ride', date: '2026-11-02', distance: 90000, moving_time: 9000 },
  { type: 'Run', date: '2026-10-25', distance: 9000, moving_time: 9000 }], new Date(2026, 10, 10))));
assert.deepStrictEqual(wkm, { 0: { km: 11, min: 84 }, 1: { km: 5.7, min: 37 }, 2: { km: 0, min: 0 } }, 'runs only, Monday weeks, an empty week is 0');
const home = html.slice(html.indexOf('async function go(){'), html.indexOf("getElementById('hSave')"));
assert(/season\(\)/.test(home), 'the graph is drawn again after a sync');
assert(/weekKm\(/.test(html) && /weekKm\(/.test(fs.readFileSync(__dirname + '/training/index.html', 'utf8')), 'both pages count km with the same function');
console.log('season graph: ok');
