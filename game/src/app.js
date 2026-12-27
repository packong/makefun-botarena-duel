// BotArena screens, all driven by the real engine in engine.js:
// Arena (live duel, play/pause/step/back), Replay (seed + log hash,
// step through why each order was won or lost), Leaderboard (round
// robin), Version comparison (X vs Y, same opponents and seeds, changed
// orders listed), Developer (bot interface, duel-log JSON export/import
// with replay verification). Screenshot mode: ?shot=arena|replay|
// leaderboard|compare&seed=7&step=18 renders that screen at that step.

import { runDuel, runLeaderboard, compareVersions } from './engine.js';
import { BOTS, taktikV1, taktikV2, exportDuelLogJSON, importDuelLogJSON, verifyDuelLog } from './bots.js';

const params = new URLSearchParams(location.search);
const state = {
  screen: params.get('shot') || 'arena',
  botA: 'Taktik', botB: 'Sprint',
  seed: Number(params.get('seed') || 7),
  leg: 1,
  step: Number(params.get('step') || 18),
  playing: false, timer: null,
};
const byName = Object.fromEntries(BOTS.map(b => [b.name, b]));
const $ = sel => document.querySelector(sel);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function duel() { return runDuel(byName[state.botA], byName[state.botB], state.seed); }

function botOptions(selected) {
  return BOTS.map(b => `<option ${b.name === selected ? 'selected' : ''}>${b.name}</option>`).join('');
}

function controlsHTML() {
  return `<div class="controls">
    <label>Bot A <select id="botA">${botOptions(state.botA)}</select></label>
    <label>Bot B <select id="botB">${botOptions(state.botB)}</select></label>
    <label>Seed <input id="seed" type="number" value="${state.seed}"></label>
    <button id="newDuel">New duel</button>
    <label>Leg <select id="leg"><option value="1" ${state.leg === 1 ? 'selected' : ''}>1 (A seat 0)</option>
    <option value="2" ${state.leg === 2 ? 'selected' : ''}>2 (seats swapped)</option></select></label>
    <button id="back">◀ step back</button>
    <button id="play">${state.playing ? 'Pause' : 'Play'}</button>
    <button id="fwd">step forward ▶</button>
    <span>order ${Math.min(state.step, 30)} / 30</span>
  </div>`;
}

function bindControls() {
  $('#botA').onchange = e => { state.botA = e.target.value; state.step = 0; render(); };
  $('#botB').onchange = e => { state.botB = e.target.value; state.step = 0; render(); };
  $('#seed').onchange = e => { state.seed = Number(e.target.value) || 0; state.step = 0; render(); };
  $('#newDuel').onclick = () => { state.step = 0; render(); };
  $('#leg').onchange = e => { state.leg = Number(e.target.value); render(); };
  $('#back').onclick = () => { state.step = Math.max(0, state.step - 1); render(); };
  $('#fwd').onclick = () => { state.step = Math.min(30, state.step + 1); render(); };
  $('#play').onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) {
      state.timer = setInterval(() => {
        if (state.step >= 30) { state.playing = false; clearInterval(state.timer); }
        else state.step++;
        render();
      }, 650);
    }
    render();
  };
}

function legRows(log) { return state.leg === 1 ? log.leg1 : log.leg2; }
function seatNames(log) { return state.leg === 1 ? [log.botA, log.botB] : [log.botB, log.botA]; }

function cardsHTML(log) {
  const rows = legRows(log), names = seatNames(log);
  const shown = rows[Math.max(0, Math.min(state.step, 30) - 1)];
  const score = state.step === 0 ? [0, 0] : shown.scoreAfter;
  const cap = state.step === 0 ? [24, 24] : shown.capacityAfter;
  return `<div class="cards">${names.map((name, seat) => `
    <div class="card"><h3>${esc(name)} <span class="style">seat ${seat}</span></h3>
      <div class="style">${esc(byName[name].style)}</div>
      <div class="score">${score[seat]} pts</div>
      <div class="capbar"><div class="capfill" style="width:${cap[seat] / 24 * 100}%"></div></div>
      <div>capacity left ${cap[seat]} / 24</div>
    </div>`).join('')}
    <div class="card"><h3>Duel total (both legs)</h3>
      <div class="score">${log.totalA} : ${log.totalB}</div>
      <div>${esc(log.botA)} vs ${esc(log.botB)} · winner: <b>${esc(log.winner)}</b></div>
    </div></div>`;
}

function rowsTableHTML(log, withWhy) {
  const rows = legRows(log), names = seatNames(log);
  const body = rows.map((r, i) => {
    const cls = i + 1 === state.step ? 'current' : (i + 1 > state.step ? 'future' : '');
    const bidCell = seat => r.bids[seat] === null
      ? '<span class="pass">pass</span>'
      : (r.winner === seat ? `<span class="win">${r.bids[seat]} ★</span>` : r.bids[seat]);
    return `<tr class="${cls}"><td>#${r.index + 1}</td><td>${r.size}</td><td>${r.ceiling}</td>
      <td>${r.cost}</td><td>${bidCell(0)}</td><td>${bidCell(1)}</td>
      <td>${r.winner === null ? '—' : esc(names[r.winner])}</td><td>${r.profit}</td>
      <td>${r.capacityAfter[0]} / ${r.capacityAfter[1]}</td>
      <td>${r.scoreAfter[0]} : ${r.scoreAfter[1]}</td>
      ${withWhy ? `<td class="why">${esc(r.why)}</td>` : ''}</tr>`;
  }).join('');
  return `<table><thead><tr><th>order</th><th>size</th><th>ceiling</th><th>cost</th>
    <th>${esc(names[0])} bid</th><th>${esc(names[1])} bid</th><th>winner</th><th>profit</th>
    <th>capacity</th><th>score</th>${withWhy ? '<th>why won / lost</th>' : ''}</tr></thead>
    <tbody>${body}</tbody></table>`;
}

function renderArena() {
  const log = duel();
  $('#screen-arena').innerHTML = `
    <div class="bigseed">Seed ${log.seed} · log hash <span class="hash">${log.hash}</span></div>
    ${controlsHTML()}${cardsHTML(log)}${rowsTableHTML(log, false)}
    <p class="note">Sealed bids: both bots bid hidden on each of 30 orders; the lowest valid
    bid (above cost 3/unit, at or below the ceiling, capacity permitting) wins and earns
    bid − cost. Leg 2 replays the same orders with seats swapped.</p>`;
  bindControls();
}

function renderReplay() {
  const log = duel();
  $('#screen-replay').innerHTML = `
    <div class="bigseed">Replay · Seed ${log.seed} · hash <span class="hash">${log.hash}</span></div>
    ${controlsHTML()}${cardsHTML(log)}${rowsTableHTML(log, true)}
    <p class="note">Same seed + same bots = exactly this log, every time. Step through to see
    why each order was won or lost; export the log on the Developer screen and re-import it
    to verify the hash against a fresh replay.</p>`;
  bindControls();
}

function renderLeaderboard() {
  const seeds = [7, 11, 23, 42, 99];
  const table = runLeaderboard(BOTS, seeds);
  $('#screen-leaderboard').innerHTML = `
    <div class="bigseed">Leaderboard</div>
    <p class="note">Round-robin: every pair, both seat orders, seeds ${seeds.join(', ')}.
    3 league points per win, 1 per draw.</p>
    <table><thead><tr><th>bot</th><th>played</th><th>wins</th><th>draws</th><th>losses</th>
    <th>league points</th><th>score for</th><th>score against</th><th>diff</th></tr></thead>
    <tbody>${table.map((r, i) => `<tr class="${i === 0 ? 'current' : ''}"><td>${i + 1}. ${esc(r.name)}</td>
      <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
      <td><b>${r.points}</b></td><td>${r.scoreFor}</td><td>${r.scoreAgainst}</td>
      <td>${r.scoreFor - r.scoreAgainst}</td></tr>`).join('')}</tbody></table>
    <div class="cards">${BOTS.map(b => `<div class="card"><h3>${esc(b.name)}</h3>
      <div class="style">${esc(b.style)}</div></div>`).join('')}</div>`;
}

function renderCompare() {
  const opponents = BOTS.filter(b => b.name !== 'Taktik');
  const seeds = [7, 11, 23];
  const { matches, changedOrders } = compareVersions(taktikV1, taktikV2, opponents, seeds);
  const xSum = matches.reduce((s, m) => s + m.xTotal, 0);
  const ySum = matches.reduce((s, m) => s + m.yTotal, 0);
  $('#screen-compare').innerHTML = `
    <div class="bigseed">Taktik v1 vs v2</div>
    <p class="note">Both versions face the same three opponents on the same seeds
    (${seeds.join(', ')}). v1 flat reserve, v2 scarcity-aware. Totals:
    <b>v1 ${xSum}</b> vs <b>v2 ${ySum}</b>; ${changedOrders.length} orders changed result.</p>
    <table><thead><tr><th>opponent</th><th>seed</th><th>v1 total</th><th>v2 total</th>
    <th>opponent vs v1</th><th>opponent vs v2</th><th>v1 hash</th><th>v2 hash</th></tr></thead>
    <tbody>${matches.map(m => `<tr><td>${esc(m.opponent)}</td><td>${m.seed}</td>
      <td>${m.xTotal}</td><td>${m.yTotal}</td><td>${m.opponentTotalX}</td><td>${m.opponentTotalY}</td>
      <td>${m.xHash}</td><td>${m.yHash}</td></tr>`).join('')}</tbody></table>
    <h3>Orders where the result changed (first 14 of ${changedOrders.length})</h3>
    <table><thead><tr><th>opponent</th><th>seed</th><th>leg</th><th>order</th><th>size</th>
    <th>ceiling</th><th>v1 bids</th><th>v2 bids</th><th>v1 winner seat</th><th>v2 winner seat</th></tr></thead>
    <tbody>${changedOrders.slice(0, 14).map(c => `<tr><td>${esc(c.opponent)}</td><td>${c.seed}</td>
      <td>${c.leg}</td><td>#${c.index + 1}</td><td>${c.size}</td><td>${c.ceiling}</td>
      <td>${c.xBids.map(b => b ?? 'pass').join(' / ')}</td>
      <td>${c.yBids.map(b => b ?? 'pass').join(' / ')}</td>
      <td>${c.xWinner ?? '—'}</td><td>${c.yWinner ?? '—'}</td></tr>`).join('')}</tbody></table>`;
}

function renderDeveloper() {
  const log = duel();
  $('#screen-developer').innerHTML = `
    <div class="bigseed">Developer</div>
    <p class="note">A bot is a JavaScript object with a name and a bid(state) function.
    state carries the order (size, ceiling, cost), your seat, capacity left, orders left
    and both scores. Return one hidden integer bid or null to pass. Add your bot to BOTS
    in game/src/bots.js and it appears in every screen.</p>
    <pre>const myBot = {
  name: 'MyBot',
  bid({ order, capacityLeft, ordersLeft }) {
    if (capacityLeft &lt; order.size) return null;      // pass: cannot deliver
    const bid = order.cost + 2;                        // cost is 3 per unit
    return bid &lt;= order.ceiling ? bid : null;         // lowest valid bid wins
  },
};</pre>
    <div class="controls">
      <button id="exportLog">Export duel log JSON (seed ${log.seed}, hash ${log.hash})</button>
      <button id="importLog">Import + verify log below</button>
      <span id="verifyResult"></span>
    </div>
    <textarea id="logText" spellcheck="false">${esc(exportDuelLogJSON(log))}</textarea>`;
  $('#exportLog').onclick = () => {
    const blob = new Blob([exportDuelLogJSON(duel())], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `botarena-duel-seed${state.seed}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  $('#importLog').onclick = () => {
    try {
      const imported = importDuelLogJSON($('#logText').value);
      const verdict = verifyDuelLog(imported, byName);
      $('#verifyResult').innerHTML =
        `<span class="verdict">seed ${imported.seed} hash <span class="hash">${esc(imported.hash)}</span>
         — ${verdict.ok ? '✓ replay hash matches' : '✗ ' + esc(verdict.reason)}</span>`;
    } catch (err) {
      $('#verifyResult').textContent = 'import failed: ' + err.message;
    }
  };
}

function render() {
  document.querySelectorAll('#tabs button').forEach(btn =>
    btn.classList.toggle('active', btn.dataset.screen === state.screen));
  document.querySelectorAll('section.screen').forEach(sec =>
    sec.classList.toggle('active', sec.id === 'screen-' + state.screen));
  ({ arena: renderArena, replay: renderReplay, leaderboard: renderLeaderboard,
     compare: renderCompare, developer: renderDeveloper })[state.screen]();
}

document.querySelectorAll('#tabs button').forEach(btn => {
  btn.onclick = () => { state.screen = btn.dataset.screen; render(); };
});
render();
