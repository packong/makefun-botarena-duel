# Build transcript - BotArena
Date: 2026-12-27. Models: Claude (engineering) + Gemini pakonho0717 (constraint review, anti-homogeneity).
Banned: greedy lowest-bid, random tie-breaks, hidden state.
Design: resource-control counter-bidding; reserve price rises with scarcity, late-round harvesting; deterministic replay_id from sha256 of log.
Files: main.py, LICENSE (MIT), README.md.
