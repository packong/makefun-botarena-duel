// BotArena engine: deterministic sealed-bid delivery-order duels.
// Rules: a duel has exactly 30 delivery orders. Each order needs 1 to 5
// capacity units and pays at most 8 to 28 points (its price ceiling).
// Each bot starts with 24 capacity units. Cost is 3 points per unit.
// On every order both bots see size, ceiling and their own remaining
// capacity, then submit one hidden integer bid or pass. A bid is valid
// only if above cost (3 * size), not above the ceiling, and the bot has
// enough capacity. The lowest valid bid wins; equal bids go to the seat
// with priority. The winner spends capacity and earns bid minus cost.
// Every order sequence is played twice with the seats swapped; the
// higher total score wins the duel, equal totals are a draw.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;

// mulberry32: small deterministic PRNG, same seed -> same orders.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The 30 orders of a duel, fully determined by the seed.
export function ordersForSeed(seed) {
  const rng = mulberry32(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    const size = 1 + Math.floor(rng() * 5);        // 1..5 units
    const ceiling = 8 + Math.floor(rng() * 21);    // 8..28 points
    orders.push({ index: i, size, ceiling, cost: COST_PER_UNIT * size });
  }
  return orders;
}

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid) && bid > order.cost &&
    bid <= order.ceiling && capacityLeft >= order.size;
}

// One leg: botSeat0 and botSeat1 play the orders once. seatPriority is
// the seat (0 or 1) that wins equal bids in this leg.
export function playLeg(botSeat0, botSeat1, orders, seatPriority) {
  const bots = [botSeat0, botSeat1];
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const rows = [];
  for (const order of orders) {
    const bids = bots.map((bot, seat) => {
      const raw = bot.bid({
        order, seat, capacityLeft: capacity[seat],
        opponentCapacityLeft: capacity[1 - seat],
        ordersLeft: ORDERS_PER_DUEL - order.index,
        score: score[seat], opponentScore: score[1 - seat],
      });
      return isValidBid(raw, order, capacity[seat]) ? raw : null;
    });
    let winner = null;
    if (bids[0] !== null && bids[1] !== null) {
      winner = bids[0] === bids[1] ? seatPriority : (bids[0] < bids[1] ? 0 : 1);
    } else if (bids[0] !== null) winner = 0;
    else if (bids[1] !== null) winner = 1;
    let profit = 0;
    if (winner !== null) {
      profit = bids[winner] - order.cost;
      capacity[winner] -= order.size;
      score[winner] += profit;
    }
    rows.push({
      index: order.index, size: order.size, ceiling: order.ceiling,
      cost: order.cost, bids: [...bids], winner, profit,
      capacityAfter: [...capacity], scoreAfter: [...score],
      why: explainRow(order, bids, winner, seatPriority),
    });
  }
  return { rows, score, capacity };
}

function explainRow(order, bids, winner, seatPriority) {
  if (winner === null) return 'both passed or bid invalid: order unfilled';
  const loser = 1 - winner;
  if (bids[loser] === null) return 'only valid bid wins';
  if (bids[0] === bids[1]) return `equal bids ${bids[0]}: seat ${seatPriority} has priority`;
  return `lowest valid bid ${bids[winner]} beats ${bids[loser]}`;
}

// Short deterministic hash of a duel log (FNV-1a, 8 hex chars).
export function duelLogHash(log) {
  const text = JSON.stringify(log);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

// A full duel: same orders twice, seats swapped. Bot A sits in seat 0 in
// leg 1 and seat 1 in leg 2; seat priority stays with seat 0, so the
// swap is what makes the rematch fair.
export function runDuel(botA, botB, seed) {
  const orders = ordersForSeed(seed);
  const leg1 = playLeg(botA, botB, orders, 0);
  const leg2 = playLeg(botB, botA, orders, 0);
  const totalA = leg1.score[0] + leg2.score[1];
  const totalB = leg1.score[1] + leg2.score[0];
  const log = {
    game: 'BotArena', version: 1, seed,
    botA: botA.name, botB: botB.name,
    orders, leg1: leg1.rows, leg2: leg2.rows,
    leg1Score: leg1.score, leg2Score: leg2.score,
    totalA, totalB,
    winner: totalA === totalB ? 'draw' : (totalA > totalB ? botA.name : botB.name),
  };
  log.hash = duelLogHash({ ...log, hash: undefined });
  return log;
}

// Round-robin leaderboard: each pair, both seat orders (runDuel already
// swaps seats), 3 league points per win, 1 per draw.
export function runLeaderboard(bots, seeds) {
  const table = new Map(bots.map(b => [b.name, {
    name: b.name, played: 0, wins: 0, draws: 0, losses: 0,
    points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        const log = runDuel(bots[i], bots[j], seed);
        const a = table.get(bots[i].name), b = table.get(bots[j].name);
        a.played++; b.played++;
        a.scoreFor += log.totalA; a.scoreAgainst += log.totalB;
        b.scoreFor += log.totalB; b.scoreAgainst += log.totalA;
        if (log.totalA > log.totalB) { a.wins++; b.losses++; a.points += 3; }
        else if (log.totalB > log.totalA) { b.wins++; a.losses++; b.points += 3; }
        else { a.draws++; b.draws++; a.points += 1; b.points += 1; }
      }
    }
  }
  return [...table.values()].sort((x, y) =>
    y.points - x.points || (y.scoreFor - y.scoreAgainst) - (x.scoreFor - x.scoreAgainst));
}

// Version comparison: version X and version Y of one bot against the
// same opponents on the same seeds; list orders whose result changed.
export function compareVersions(botX, botY, opponents, seeds) {
  const matches = [];
  const changedOrders = [];
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const x = runDuel(botX, opponent, seed);
      const y = runDuel(botY, opponent, seed);
      matches.push({
        opponent: opponent.name, seed,
        xTotal: x.totalA, yTotal: y.totalA, opponentTotalX: x.totalB,
        opponentTotalY: y.totalB, xHash: x.hash, yHash: y.hash,
      });
      for (const leg of ['leg1', 'leg2']) {
        for (let i = 0; i < ORDERS_PER_DUEL; i++) {
          const rx = x[leg][i], ry = y[leg][i];
          if (rx.winner !== ry.winner || rx.profit !== ry.profit) {
            changedOrders.push({
              opponent: opponent.name, seed, leg, index: i,
              size: rx.size, ceiling: rx.ceiling,
              xBids: rx.bids, yBids: ry.bids,
              xWinner: rx.winner, yWinner: ry.winner,
            });
          }
        }
      }
    }
  }
  return { matches, changedOrders };
}
