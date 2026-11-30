---
status: partly superseded by ADR-0006 (why text); the rest stands
---

# Only totals leave the manager's view; why text is never saved

Individual Boss Room answers (picks, want-to-lead, approach picks) stay private to the crawler's manager, and why lines are read live from the vote source and kept only in memory. Gestalt, the Share export and the shared Bestiary list get totals with no names, addresses or why text. Gestalt must never open the sessions file. This keeps the exercise honest and stops it from becoming an evaluation tool. The cost is that why text can't be analyzed later, and cross-Party views can't drill into individuals.
