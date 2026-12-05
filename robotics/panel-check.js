/* The control panel: radar table rows, command wording and status. Run: node robotics/panel-check.js */
const assert = require('assert');
const { radarRows, cmdLabel, cmdStatus, radarAge, changedBars, blindLine } = require('./panel.js');
const now = Date.parse('2026-12-04T21:00:00Z'), g = v => Array(9).fill(v);
const radar = { at: now - 20e3, live: true, still: [0, 0, 100, 84, 50, 40, 30, 20, 10], move: g(5),
  window: { seconds: 600, n: 6000, stillLow: [0, 0, 41, 38, 9, 8, 7, 6, 5], stillHigh: g(100) },
  savedBars: { read: true, still: [0, 0, 8, 8, 8, 30, 20, 20, 20], move: [50, 50, 30, 30, 20, 15, 15, 15, 15], noOneSeconds: 5 } };

// one row per 0.75 m gate, sofa = gates 2-3
const rows = radarRows(radar);
assert.equal(rows.length, 9);
assert.deepEqual(rows[2], { gate: 2, from: '1.50', to: '2.25', live: 100, low: 41, high: 100, still: 8, move: 30, sofa: true });
assert.equal(rows[4].sofa, false);
assert.equal(rows[8].to, '6.75');
assert.deepEqual(radarRows(null), []);
// a part missing (wires silent, bars not read): blanks, not zeros
const part = radarRows({ at: now, live: false, still: null, move: null, window: {}, savedBars: { read: false, still: null } });
assert.equal(part[3].live, null);
assert.equal(part[3].still, null);

// what a button asked for, in words
assert.equal(cmdLabel({ what: 'blind', side: 'both', pos: 0 }), 'Blinds both: open');
assert.equal(cmdLabel({ what: 'blind', side: 'left', pos: 100 }), 'Blind left: close');
assert.equal(cmdLabel({ what: 'blind', side: 'right', pos: 58 }), 'Blind right: 58% closed');
assert.equal(cmdLabel({ what: 'blind', side: 'both', pos: -1 }), 'Blinds both: stop');
assert.equal(cmdLabel({ what: 'lights', state: 'auto' }), 'Lights: automatic');
assert.equal(cmdLabel({ what: 'lights', state: 'on' }), 'Lights: on');
assert.equal(cmdLabel({ what: 'radar_reset' }), 'Radar: new window');
assert.equal(cmdLabel({ what: 'radar_bars' }), 'Radar: re-read bars');
assert.equal(cmdLabel({ what: 'radar_set', gate: 3, still: 12, move: -1 }), 'Radar gate 3: still bar 12');
assert.equal(cmdLabel({ what: 'radar_set', gate: 4, still: 8, move: 20 }), 'Radar gate 4: still bar 8, moving 20');

// status from the queue; over 2 min with no answer = the board is not answering
assert.equal(cmdStatus({ state: 'waiting', at: now - 10e3 }, now), 'waiting for the board');
assert.equal(cmdStatus({ state: 'sent', at: now - 40e3 }, now), 'the board has it');
assert.equal(cmdStatus({ state: 'waiting', at: now - 150e3 }, now), 'the board is not answering');
assert.equal(cmdStatus({ state: 'sent', at: now - 150e3 }, now), 'the board is not answering');
assert.equal(cmdStatus({ state: 'done', at: now - 150e3, note: 'moving' }, now), 'done: moving');
assert.equal(cmdStatus({ state: 'failed', note: 'Tuya did not take it' }, now), 'failed: Tuya did not take it');

// radar freshness: the board posts every 30 s
assert.equal(radarAge(radar, now), null);
assert.equal(radarAge({ at: now - 5 * 60e3, live: true }, now), 'No radar data for 5 min: the board may be offline.');
assert.equal(radarAge({ at: now, live: false }, now), 'The radar wires send nothing.');
assert.equal(radarAge(null, now), 'No radar data yet.');

// Save sends only the gates whose bars were changed
assert.deepEqual(changedBars(rows, { 2: { still: '8', move: '30' }, 3: { still: '12', move: '30' }, 4: { still: '8', move: '25' } }),
  [{ gate: 3, still: 12, move: 30 }, { gate: 4, still: 8, move: 25 }]);
assert.deepEqual(changedBars(rows, {}), []);
assert.throws(() => changedBars(rows, { 3: { still: '120', move: '30' } }), /0 to 100/);
// blind ends: nudge and "Set as" wording; the line under each blind's buttons
assert.equal(cmdLabel({ what: 'blind_jog', side: 'left', pts: -5 }), 'Blind left: up 5');
assert.equal(cmdLabel({ what: 'blind_jog', side: 'right', pts: 1 }), 'Blind right: down 1');
assert.equal(cmdLabel({ what: 'blind_mark', side: 'left', end: 'open' }), 'Blind left: top saved');
assert.equal(cmdLabel({ what: 'blind_mark', side: 'right', end: 'closed' }), 'Blind right: closed saved');
assert.equal(blindLine({ open: 23, closed: 88, pos: 41 }), 'top 23 · closed 88 · now 41');
assert.equal(blindLine({ open: 20, closed: 90, pos: -1 }), 'top 20 · closed 90 · now –');
assert.equal(blindLine(null), 'no word from the board yet');
console.log('control panel ok');
