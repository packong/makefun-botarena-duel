// Bot interface (developer page): a bot is an object with a name and a
// bid(state) function. state = { order: {index,size,ceiling,cost}, seat,
// capacityLeft, opponentCapacityLeft, ordersLeft, score, opponentScore }.
// bid returns one hidden integer bid, or null to pass. A bid counts only
// if cost < bid <= ceiling and capacityLeft >= order.size; the lowest
// valid bid wins the order and earns bid - cost. To add a bot, write a
// bid function like the four reference bots below and add it to BOTS.
//
// Duel log export/import: exportDuelLogJSON(log) serializes a full duel
// log (seed, orders, both legs, totals, hash); importDuelLogJSON(text)
// parses and validates it, and verifyDuelLog(log, botsByName) replays
// the seed and checks the hash, so an imported log is provably the same
// duel. All behaviour here is deterministic: no Math.random, no clock.

import { mulberry32, runDuel } from './engine.js';

function clampBid(value, order, capacityLeft) {
  if (capacityLeft < order.size) return null;
  const bid = Math.round(value);
  if (bid <= order.cost) return order.cost + 1 <= order.ceiling ? order.cost + 1 : null;
  return Math.min(bid, order.ceiling);
}

// Sprint bids low to win volume: cost + 1 or 2, passes only when full.
export const sprintBot = {
  name: 'Sprint',
  style: 'bids low to win volume',
  bid({ order, capacityLeft }) {
    return clampBid(order.cost + (order.size >= 4 ? 2 : 1), order, capacityLeft);
  },
};

// Marge bids for margin: wants at least 4 points profit per order.
export const margeBot = {
  name: 'Marge',
  style: 'bids for margin, passes thin orders',
  bid({ order, capacityLeft }) {
    const want = order.cost + 4 + order.size;
    if (want > order.ceiling) return null;
    return clampBid(want, order, capacityLeft);
  },
};

// Taktik adapts to remaining capacity and orders left: scarce capacity
// raises the reserve price, late orders lower it (harvest before the end).
export const taktikBot = {
  name: 'Taktik',
  style: 'adapts reserve price to capacity and time left',
  bid({ order, capacityLeft, ordersLeft }) {
    if (capacityLeft < order.size) return null;
    const scarcity = 1 - capacityLeft / 24;
    const urgency = 1 - ordersLeft / 30;
    const margin = 1 + Math.round(6 * scarcity) - Math.round(3 * urgency);
    const bid = order.cost + Math.max(1, margin);
    if (bid > order.ceiling && urgency < 0.7) return null;
    return clampBid(bid, order, capacityLeft);
  },
};

// Zufall-fix is seeded pseudo-random: its stream is keyed by the order
// index and seat, so the same duel always replays identically.
export const zufallFixBot = {
  name: 'Zufall-fix',
  style: 'seeded pseudo-random bids',
  bid({ order, seat, capacityLeft }) {
    if (capacityLeft < order.size) return null;
    const rng = mulberry32(1000 + order.index * 17 + seat * 131);
    const span = order.ceiling - order.cost;
    if (span <= 0) return null;
    if (rng() < 0.15) return null;
    return order.cost + 1 + Math.floor(rng() * span);
  },
};

export const BOTS = [sprintBot, margeBot, taktikBot, zufallFixBot];

// Two versions of one bot for the version-comparison screen: v1 keeps a
// flat reserve, v2 adds the capacity-scarcity term.
export const taktikV1 = {
  name: 'Taktik v1',
  style: 'flat reserve price',
  bid({ order, capacityLeft }) {
    return clampBid(order.cost + 3, order, capacityLeft);
  },
};
export const taktikV2 = {
  name: 'Taktik v2',
  style: 'scarcity-aware reserve price',
  bid(state) { return taktikBot.bid(state); },
};

export function exportDuelLogJSON(log) {
  return JSON.stringify(log, null, 2);
}

export function importDuelLogJSON(text) {
  const log = JSON.parse(text);
  if (log.game !== 'BotArena' || !Number.isInteger(log.seed) ||
      !Array.isArray(log.orders) || log.orders.length !== 30 ||
      !Array.isArray(log.leg1) || !Array.isArray(log.leg2) ||
      typeof log.hash !== 'string') {
    throw new Error('not a BotArena duel log');
  }
  return log;
}

// Replay an imported log from its seed with the named bots and check
// that totals and hash match: determinism made visible.
export function verifyDuelLog(log, botsByName) {
  const a = botsByName[log.botA], b = botsByName[log.botB];
  if (!a || !b) return { ok: false, reason: 'unknown bot in log' };
  const replay = runDuel(a, b, log.seed);
  const ok = replay.hash === log.hash &&
    replay.totalA === log.totalA && replay.totalB === log.totalB;
  return { ok, replayHash: replay.hash, reason: ok ? 'hash matches replay' : 'hash differs' };
}
