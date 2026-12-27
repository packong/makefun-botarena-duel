// BotArena replayable duel: resource-control counter-bidding (Gemini-reviewed)
type Order = { id: number; value: number; cost: number; size: number };
class CounterBidder {
  capacity = 10; won: [number, number][] = [];
  constructor(private reserve = 0.35) {}
  bid(o: Order, round: number, total: number): number | null {
    if (this.capacity <= 0) return null;
    const scarcity = 1 - this.capacity / 10, urgency = round / Math.max(total, 1);
    const floor = o.cost * (1 + this.reserve + 0.6 * scarcity - 0.25 * urgency);
    if ((o.value - floor) / o.size < 2 && urgency < 0.8) return null;
    return Math.round(Math.min(floor, o.value * 0.92) * 100) / 100;
  }
  settle(o: Order, price: number) { this.capacity -= o.size; this.won.push([o.id, price]); }
}
function mulberry(seed: number) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function run(seed = 7, rounds = 40) {
  const rng = mulberry(seed), bots = [new CounterBidder(), new CounterBidder(0.18)], log: unknown[] = [];
  for (let r = 0; r < rounds; r++) {
    const o: Order = { id: r, value: 40 + Math.floor(rng() * 100), cost: 15 + Math.floor(rng() * 55), size: 1 + Math.floor(rng() * 3) };
    const bids = bots.map((b, i) => [b.bid(o, r, rounds), i] as const).filter(([p]) => p !== null) as [number, number][];
    if (bids.length) { const [price, i] = bids.sort((a, b) => a[0] - b[0])[0]; bots[i].settle(o, price); log.push({ round: r, order: o, price, winner: i }); }
  }
  return { log };
}
console.log(JSON.stringify(run(), null, 2));
