---
status: accepted (owner, 2026-10-29)
---

# The feedback loop runs on a totals-only Party read packet, anchor rooms and pressure variety; the individual loop stays local

Boss Rooms is a loop: the next vignette should answer how the Party read the last one. Between Sessions, Mordecai exports a `mordecai.partyread/1` packet for one played Session: domain splits, top themes, agreement bands, option counts, reason-tag counts and history, with no names, Crawler IDs, individual answers, why text or debrief free text, and empty blind spots under 5 voters (ADR 0004/0006). The "Draft next vignette" brief tells Copilot or Gestalt to press the domain the Party read least, never the same domain more than 2 vignettes in a row (`history.lastPressedDomains`), and to stop when the quarterly anchor room is due (`history.anchorDue`). The anchor is one Raid per Party, rerun each quarter, so change stays visible while everything else adapts. The manager approves every vignette; it arrives as a draft or a Loot box. Individual data never goes to AI: for Duel prep, Mordecai picks a Crawler's next vignette from the library locally, by rule.

## Consequences

- The packet is a privacy boundary: a generator test injects names and why text and asserts none of it leaves.
- Gestalt may read packets the manager gives it as files; it never opens `boss-sessions.json`.
- Small Parties still produce small counts (for example one vote for an option). The packet is totals, but the manager should know that counts of 1 can point to a person in a small Party.
- Agreement bands map to the engine: Strong (W ≥ 0.5), Mixed (W ≥ 0.3), Scattered (below), Too few (W not computable, or fewer than `minVoters` = 6 counted votes). Blind spots keep a separate 5-voter floor.
- The prediction question is off, so packets carry an empty `predictedMostPicked`.
