/* Robotics: the control panel for the smart things (4 Dec 2026).
   Georgi: "i want it to be a control panel for the smart things". Blinds, living-room lights and
   the radar (live energy per 0.75 m gate, the window's low / high, the bars saved in the radar).
   The page can't reach the board (plain HTTP at home), so a button queues a command in the hub
   (action=lights&cmd=do, lifehub-script/Lights.js) and the board fetches it on its 30 s post.
   Blind ends (5 Dec 2026, Georgi: "a control panel where i set the top and bottom by buttons so i can
   exactly set the positions"): nudge a blind with the arrows, then Set as top / Set as closed.
   Run: node robotics/panel-check.js */
const NO_ANSWER_MS = 2 * 60e3;   // the board posts every 30 s: 2 min without an answer = it is not answering
const RADAR_OLD_MS = 2 * 60e3;

function radarRows(r) {
  if (!r) return [];
  const w = r.window || {}, b = r.savedBars || {}, at = (a, i) => (Array.isArray(a) ? a[i] : null);
  return Array.from({ length: 9 }, (_, g) => ({
    gate: g, from: (g * 0.75).toFixed(2), to: ((g + 1) * 0.75).toFixed(2),
    live: at(r.still, g), low: at(w.stillLow, g), high: at(w.stillHigh, g),
    still: at(b.still, g), move: at(b.move, g), sofa: g === 2 || g === 3,
  }));
}

function cmdLabel(c) {
  if (c.what === 'blind') {
    const who = c.side === 'both' ? 'Blinds both' : `Blind ${c.side}`;
    return `${who}: ${c.pos < 0 ? 'stop' : c.pos === 0 ? 'open' : c.pos === 100 ? 'close' : c.pos + '% closed'}`;
  }
  if (c.what === 'blind_jog') return `Blind ${c.side}: ${c.pts < 0 ? 'up' : 'down'} ${Math.abs(c.pts)}`;
  if (c.what === 'blind_mark') return `Blind ${c.side}: ${c.end === 'open' ? 'top' : 'closed'} saved`;
  if (c.what === 'lights') return `Lights: ${c.state === 'auto' ? 'automatic' : c.state}`;
  if (c.what === 'radar_reset') return 'Radar: new window';
  if (c.what === 'radar_bars') return 'Radar: re-read bars';
  if (c.what === 'radar_set') return `Radar gate ${c.gate}: still bar ${c.still}${c.move >= 0 ? `, moving ${c.move}` : ''}`;
  return c.what;
}

// One blind's saved ends and last known position, in the motor's own numbers (board's blinds JSON).
function blindLine(s) {
  if (!s) return 'no word from the board yet';
  const v = x => (x == null || x < 0 ? '–' : x);
  return `top ${v(s.open)} · closed ${v(s.closed)} · now ${v(s.pos)}`;
}

function cmdStatus(c, now) {
  if (c.state === 'done') return 'done' + (c.note ? ': ' + c.note : '');
  if (c.state === 'failed') return 'failed' + (c.note ? ': ' + c.note : '');
  if (now - c.at > NO_ANSWER_MS) return 'the board is not answering';
  return c.state === 'sent' ? 'the board has it' : 'waiting for the board';
}

function radarAge(r, now) {
  if (!r) return 'No radar data yet.';
  if (now - r.at > RADAR_OLD_MS) return `No radar data for ${Math.round((now - r.at) / 60e3)} min: the board may be offline.`;
  if (!r.live) return 'The radar wires send nothing.';
  return null;
}

// Bar inputs -> the radar_set commands for the gates that changed. edits = {gate: {still, move}} as typed.
function changedBars(rows, edits) {
  const out = [];
  rows.forEach(r => {
    const e = edits[r.gate]; if (!e) return;
    const st = Number(e.still), mv = Number(e.move);
    if (![st, mv].every(v => Number.isInteger(v) && v >= 0 && v <= 100)) throw new Error(`Gate ${r.gate}: bars go from 0 to 100`);
    if (st !== r.still || mv !== r.move) out.push({ gate: r.gate, still: st, move: mv });
  });
  return out;
}

if (typeof module !== 'undefined') module.exports = { radarRows, cmdLabel, cmdStatus, radarAge, changedBars, blindLine };

if (typeof document !== 'undefined') (function () {
  const box = document.getElementById('panel'); if (!box) return;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const hm = ms => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const v = x => (x == null ? '–' : x);
  let data = null, busy = false, timer = 0;

  async function call(q) {
    if (!window.HubSync || !HubSync.on()) return null;
    const c = HubSync.cfg();
    const url = c.url + (c.url.includes('?') ? '&' : '?') + 't=' + encodeURIComponent(c.tok) + '&action=lights' + q;
    try { return await (await fetch(url)).json(); } catch (e) { return { error: 'Offline. Try again.' }; }
  }
  function toast(m) { const t = document.getElementById('toast'); if (!t) return; t.textContent = m; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2400); }
  async function load() {
    const r = await call('&cmd=panel');
    if (!r) return;
    if (r.error) { if (data) toast(r.error); return; }
    data = r; render();
    // while a command is open, look again soon; otherwise every 30 s (the board's own pace)
    const open = (r.cmds || []).some(c => c.state === 'waiting' || c.state === 'sent');
    clearTimeout(timer); timer = setTimeout(() => { if (!document.hidden) load(); }, open ? 8000 : 30000);
  }
  async function send(what, args) {
    const r = await call('&cmd=do&what=' + encodeURIComponent(what) + '&args=' + encodeURIComponent(JSON.stringify(args || {})));
    if (!r) { toast('Sign in on the Training page first.'); return false; }
    if (r.error) { toast(r.error); return false; }
    data.cmds = r.cmds; return true;
  }

  function render() {
    if (!data) return;
    const now = data.now || Date.now(), r = data.radar, rows = radarRows(r), age = radarAge(r, now);
    const cmds = (data.cmds || []).slice(-6).reverse();
    const b = (what, args, label, cls) => `<button class="btn sm${cls ? ' ' + cls : ''}" data-what="${what}" data-args='${esc(JSON.stringify(args || {}))}'>${label}</button>`;
    const blindRow = (side, name) => `<div class="prow"><span>${name}</span>${b('blind', { side, pos: 0 }, 'Open', 'ghost')}${b('blind', { side, pos: 100 }, 'Close', 'ghost')}${b('blind', { side, stop: 1 }, 'Stop', 'ghost')}</div>`;
    const jog = (side, pts) => b('blind_jog', { side, pts }, (pts < 0 ? '▲' : '▼') + Math.abs(pts), 'ghost');
    const endRow = side => `<div class="prow"><span></span>${jog(side, -5)}${jog(side, -1)}${jog(side, 1)}${jog(side, 5)}${b('blind_mark', { side, end: 'open' }, 'Set as top')}${b('blind_mark', { side, end: 'closed' }, 'Set as closed')}</div>
      <p class="sub pline">${esc(blindLine(data.blinds && data.blinds[side]))}</p>`;
    const w = r && r.window;
    box.innerHTML = `
      <div class="ttl"><b>Control panel</b><span class="tag${age ? ' late' : ''}">${r ? 'radar ' + hm(r.at) : 'no radar data'}</span></div>
      <h4 class="ph">Blinds</h4>${blindRow('both', 'Both')}${blindRow('left', 'Left')}${endRow('left')}${blindRow('right', 'Right')}${endRow('right')}
      <h4 class="ph">Living-room lights</h4>
      <div class="prow">${b('lights', { state: 'on' }, 'On', 'ghost')}${b('lights', { state: 'off' }, 'Off', 'ghost')}${b('lights', { state: 'auto' }, 'Automatic')}</div>
      <p class="sub">On / Off work like the switch: automation pauses until the room is empty for a while. Automatic ends the pause now.</p>
      <h4 class="ph">Radar</h4>
      ${age ? `<p class="warn">${esc(age)}</p>` : ''}
      <div class="prow">${b('radar_reset', {}, 'Start new window', 'ghost')}${b('radar_bars', {}, 'Re-read bars', 'ghost')}
        <span class="sub">${w && w.n ? `window: ${Math.round(w.seconds / 60)} min, ${w.n} readings` : ''}</span></div>
      ${rows.length ? `<form class="rbars" autocomplete="off"><div class="rtab"><table>
        <thead><tr><th>Gate</th><th>Distance</th><th>Live</th><th>Window low</th><th>Window high</th><th>Still bar</th><th>Moving bar</th></tr></thead>
        <tbody>${rows.map(x => `<tr class="${x.sofa ? 'sofa' : ''}"><td>${x.gate}${x.sofa ? ' · sofa' : ''}</td><td>${x.from}–${x.to} m</td>
          <td>${v(x.live)}</td><td>${v(x.low)}</td><td>${v(x.high)}</td>
          <td><input name="s${x.gate}" type="number" inputmode="numeric" min="0" max="100" value="${x.still == null ? '' : x.still}"${x.still == null ? ' disabled' : ''}></td>
          <td><input name="m${x.gate}" type="number" inputmode="numeric" min="0" max="100" value="${x.move == null ? '' : x.move}"${x.move == null ? ' disabled' : ''}></td></tr>`).join('')}</tbody>
        </table></div><button class="btn sm" type="submit">Save bars</button></form>
        <p class="sub">Lower bar = more sensitive. A person is seen when the live number is above the bar. Window low while you sit still and window high in an empty room show where the bar can go. Saved bars are read back from the radar.</p>` : ''}
      ${cmds.length ? `<h4 class="ph">Last commands</h4>${cmds.map(c => `<div class="lev"><span>${hm(c.at)}</span><em>${esc(cmdLabel(c))} · <b class="${c.state === 'failed' || cmdStatus(c, now).includes('not answering') ? 'bad' : c.state === 'done' ? 'good' : ''}">${esc(cmdStatus(c, now))}</b></em></div>`).join('')}` : ''}`;
    box.classList.remove('hidden');
  }

  box.addEventListener('click', async e => {
    const btn = e.target.closest('[data-what]'); if (!btn || busy) return;
    busy = true; btn.disabled = true;
    const ok = await send(btn.dataset.what, JSON.parse(btn.dataset.args));
    busy = false; render();
    if (ok) { toast('Sent. The board picks it up within 30 s.'); clearTimeout(timer); timer = setTimeout(load, 8000); }
  });
  box.addEventListener('submit', async e => {
    e.preventDefault();
    const f = e.target, rows = radarRows(data.radar), edits = {};
    rows.forEach(x => { if (f['s' + x.gate] && !f['s' + x.gate].disabled) edits[x.gate] = { still: f['s' + x.gate].value, move: f['m' + x.gate].value }; });
    let list;
    try { list = changedBars(rows, edits); } catch (err) { toast(err.message); return; }
    if (!list.length) { toast('No bar changed.'); return; }
    if (busy) return; busy = true;
    for (const c of list) if (!(await send('radar_set', c))) break;
    busy = false; render();
    toast(`Sent ${list.length} gate${list.length > 1 ? 's' : ''}. Read back in about 30 s.`);
    clearTimeout(timer); timer = setTimeout(load, 8000);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load();
})();
