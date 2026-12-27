# BotArena replayable duel: resource-control counter-bidding (Gemini-reviewed)
# Not greedy-lowest: reserve price rises as capacity depletes; harvest late.
import hashlib, json, random

class CounterBidder:
    def __init__(self, capacity=10, reserve=0.35):
        self.capacity, self.reserve, self.won = capacity, reserve, []
    def bid(self, order, round_no, total):
        if self.capacity <= 0:
            return None
        scarcity = 1 - self.capacity / 10
        urgency = round_no / max(total, 1)
        floor = order['cost'] * (1 + self.reserve + 0.6 * scarcity - 0.25 * urgency)
        if (order['value'] - floor) / order['size'] < 2.0 and urgency < 0.8:
            return None
        return round(min(floor, order['value'] * 0.92), 2)
    def settle(self, order, price):
        self.capacity -= order['size']
        self.won.append((order['id'], price))

def run(seed=7, rounds=40):
    rng = random.Random(seed)
    bots = [CounterBidder(), CounterBidder(reserve=0.18)]
    log = []
    for r in range(rounds):
        o = {'id': r, 'value': rng.randint(40, 140), 'cost': rng.randint(15, 70), 'size': rng.randint(1, 3)}
        bids = [(b.bid(o, r, rounds), i) for i, b in enumerate(bots)]
        bids = [(p, i) for p, i in bids if p is not None]
        if bids:
            price, i = min(bids)
            bots[i].settle(o, price)
            log.append({'round': r, 'order': o, 'price': price, 'winner': i})
    rid = hashlib.sha256(json.dumps(log, sort_keys=True).encode()).hexdigest()[:16]
    return {'replay_id': rid, 'log': log}

if __name__ == '__main__':
    print(json.dumps(run(), indent=2))
