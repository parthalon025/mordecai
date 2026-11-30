# Boss Rooms v1.6.0: the Raid tree, the thinking map and the feedback loop

Status: ready-for-agent

Build starts after the owner's "go". All checkpoint items are decided (owner, 2026-10-29). Vocabulary: GLOSSARY.md. ADRs: 0001–0006 stand, with 0006 amended by 0010; 0007, 0008 and 0010 are accepted; 0009 is rejected. Contract files: the `mordecai.raid/1` and `mordecai.partyread/1` schemas (x1.1), `mordecai.importerrors/1` (x1.0), three Copilot briefs (x1.1 where changed) and the owner's two examples.

## Problem Statement

As a manager, I run Boss Rooms with my Party, but a Raid today is a short script I can't see: one approach map, one shared set of counteraction options, and the same reactions on both turns. I can't draft a Raid with Copilot without retyping it, and nothing from one Session shapes the next. The why lines, which say most about how people read a situation, are read once and lost. I can see what the Party thinks the work needs and who could lead it, but not how each Crawler reads situations, or how the Party reads them together, in a given kind of problem. Some wording in the app ("gap covered", "most likely") also sounds like grading, and Mordecai suggests when to end a Raid, which should be my call.

## Solution

Boss Rooms becomes a loop, not a poll. I present a vignette (a Single room or a Raid). The Party works through it: a silent vote 1, a round robin in random order, vote 2, the boss's reaction, a counteraction, and a debrief. Mordecai captures the answers as structured data and feeds them back at two speeds:

- **In the Session (no AI):** I build the Raid as a visible tree, left to right: Room → Approach vote (A–D, each with a hidden domain) → the boss reacts → Counteraction vote → Turn 2 → Merge. Guided mode fills it one stage at a time. Every line can be set with a "Goes to" picker or drawn by dragging. A validator checks the tree, and I walk a path, then lock it. During play, the locked tree picks the reaction from the Party's choice, ties are mine to break privately, and afterwards the path taken lights up.
- **Between Sessions (Copilot or Gestalt, by clipboard and files only):** "Copy for Copilot" gives me a brief to draft a Raid; I paste the reply back and fix it in one loop. After a Session, I export a totals-only Party read and use "Draft next vignette" to get the next Raid, which presses the domain the Party read least, with variety, and a quarterly anchor room to see change.

Why text is coded into reason tags and kept privately until I delete it. A private thinking map shows how each Crawler and the Party read situations per Problem set, as plain statements with counts and time windows, never scores. It is hidden in Presenting mode and feeds Duel prep. Nothing is scored, ranked or marked right or wrong. A vote is a stated view, not proof of behavior. Boss Rooms data is never used for performance reviews, hiring, promotion or pay.

## User Stories

### Builder and guided mode
1. As a manager, I want to see a Raid as a tree that reads left to right (Room, Approach vote, Reactions, Counteraction vote, Turn 2, Merge), so that I understand every path before the Party plays.
2. As a manager, I want guided mode on by default, so that I fill the tree one stage at a time instead of facing an empty canvas.
3. As a manager, I want guided mode to ask, in order, for approaches, Turn 1 reactions, counteraction options after each Turn 1 reaction, Turn 2 reactions or "end early", counteraction options after each Turn 2 reaction, the merge, contingency injects, then preview and lock, so that no stage is forgotten.
4. As a manager, I want exactly four approaches, one per domain, with the domain hidden from voters, so that the vote reads how people lean without labeling them.
5. As a manager, I want each Turn 1 reaction to have a Normal and a Heroic version, so that reruns raise the stakes.
6. As a manager, I want Turn 2 reactions on their own cards with one version, so that Turn 2 can differ from Turn 1 without doubling my writing.
7. As a manager, I want writing guidance on each reaction card (Normal is a plausible response; Heroic hurts the chosen approach most; it presses a domain the option behind it does not use), so that reactions push on the gap.
8. As a manager, I want decision points (diamonds after each vote), branches and the shared sequel (the Merge) named on screen, so that different Parties can be compared at the Merge.
9. As a manager, I want up to three contingency injects (speed up, slow down, redirect), each with a source, so that I can steer a live Session.

### Pickers and canvas
10. As a manager, I want a "Goes to" picker on every card, so that I can set every line by keyboard, screen reader or phone.
11. As a manager, I want to drag a line from a card's dot to its target, so that building on a large screen is fast.
12. As a manager, I want lines drawn from the same data the pickers set, so that the two methods never disagree.
13. As a manager, I want the tree to stack vertically with nested collapsible branches below about 900 px, so that I can build and review on a narrow screen.
14. As a manager, I want the builder to work at 390 px, so that I can check a Raid on my phone.

### Validation and versions
15. As a manager, I want a validation panel that lists every issue with its rule ID and a link to its card, so that I fix the exact field.
16. As a manager, I want errors (one line out, forward only, at most three reactions per move, four approaches one per domain, four counteraction options one per domain, Heroic present on Turn 1, one version on Turn 2, no approach straight to the Merge, references, unique IDs, reachable cards, wording) to block lock, so that only sound trees are played.
17. As a manager, I want an amber warning, with the reason on the card, when a reaction presses a domain the option behind it uses, so that I can decide whether to keep it.
18. As a manager, I want "Split this reaction" when a shared reaction presses a domain that one of its options uses, so that every option meets a real gap.
19. As a manager, I want lock to need zero errors and an acknowledgment of each warning, so that I lock knowingly.
20. As a manager, I want locking to freeze lines and cards, so that a Session plays what I reviewed.
21. As a manager, I want each edit after lock, and each import, to make a new tree version while the old one stays, so that Sessions played on the old version stay comparable.
22. As a manager, I want my v1.5.0 Raids carried into the new tree as their first version, so that nothing I built is lost.

### Copilot round trip and paste
23. As a manager, I want "Copy for Copilot" to put a filled brief (category, pressures, my notes, the schema) on the clipboard or in a .txt file, so that Copilot drafts a Raid in the right shape.
24. As a manager, I want the brief to tell Copilot to ask me up to three questions first, so that the scenario fits my workplace.
25. As a manager, I want a Paste Raid box that accepts code fences, smart quotes, trailing commas and a byte-order mark, so that small AI quirks don't block me.
26. As a manager, I want unknown fields and over-long text rejected with a clear message, and all text treated as data, so that pasted content can't break or run anything.
27. As a manager, I want a pasted Raid drawn as a tree with its issues on the cards, so that I review it the same way as a hand-built one.
28. As a manager, I want "Copy errors for Copilot" to give me a fix brief with the issues and the last JSON, so that one loop repairs a draft.
29. As a manager, I want every import to arrive as an unlocked draft, so that nothing reaches my Party without my review.
30. As a manager, I want briefs to carry no names, votes or why text, so that they are safe for Copilot on my work account.
31. As a manager, I want to export a locked Raid with no Party data and import another manager's, so that good Raids spread.
32. As Gestalt, I want to use the Raid schema as structured output, so that my loot-box Raids always have the right shape.
33. As Copilot, I want a brief that states the structure, reaction rules, wording rules and output format, so that my first draft passes the validator.

### Live Raid
34. As a manager, I want the locked tree to select the boss's reaction from the Party's choice, so that the reaction is immediate and predictable.
35. As a manager, I want Normal on a Raid's first run and Heroic on reruns, so that a Party meets a harder boss when it returns.
36. As a manager, I want "end early" only after a Turn 1 counteraction, never straight from an approach, so that every Party meets at least one reaction.
37. As a manager, I want to decide when to end the Raid, with no +20 suggestion, so that the call is mine.
38. As a manager, I want the shared screen to show "Tie: the leader decides" when the Party ties at a decision point, and to pick privately, so that no names appear and the split is recorded.
39. As a manager, I want to walk a path on my private screen during a live Raid, disabled in Presenting mode, so that I can preview without the Party seeing.
40. As a manager, I want the played path lit on the tree and the untaken branches faint, so that the debrief can walk "Paths not taken".
41. As a manager, I want each Session to record the tree version, each chosen option, each reaction and its version, and any tie split, so that the record is complete.

### Capture and new questions
42. As a Crawler, I want to keep voting with my three picks, a required why, an optional want-to-lead rating and the approaches most and least like me, so that the form stays familiar.
43. As a Crawler, I want "What will this situation test next? (optional)" with one choice per domain at the action's vote 1, so that I state an independent expectation.
44. As a Crawler, I want "How sure are you? (optional)" (1–5) on every vote, so that I can say how settled I am.
45. As a Crawler, I want a short debrief vote after the Merge ("Most useful strength today", "One thing to change"), so that I credit what helped.
46. As a manager, I want the new questions learned from one test vote and old forms to keep working, so that I don't rebuild my form.
47. As a manager, I want time to vote, whether a Crawler's approach won, and whether their counteraction moved toward the pressed domain derived without new questions, so that the form stays short.
48. As a Crawler, I want each vote, with every optional question, to take under two minutes, so that voting doesn't crowd out the discussion.

### Why text, reason tags and delete
49. As a manager, I want why lines coded into reason tags (customer, people, process, risk, speed, long term, evidence) by fixed rules, so that tagging is predictable and needs no AI.
50. As a manager, I want "untagged" for slang, very short answers and other languages, and tag coverage as a percentage, so that I see how much the tags miss.
51. As a manager, I want each why line marked as matching its picks or not, so that I see whether reasons and picks agree.
52. As a manager, I want why text kept privately until I delete it, so that patterns can draw on it for as long as I choose.
53. As a manager, I want to delete saved why text per Session or all at once, and have it deleted when I delete a Session, so that I control what is kept.
54. As a manager, I want each delete to show a guided "Clear Form responses" step, so that the original form answers go too.
55. As a Crawler, I want the form to say "the manager keeps these answers until they delete them, including the original form responses", so that I know what I'm sharing.
56. As a manager, I want reason tags kept after the text is deleted, and quotes removed, so that patterns survive without the words.
57. As Gestalt, I never open the sessions file and never receive why text, so that private reasons stay with the manager.

### Thinking map and statements
58. As a manager, I want each Crawler's thinking map per Problem set (first read, settled view, openness, what they expect next, certainty, instinct to act, what they reach for under pressure, pace, reasons), so that I understand how they read situations.
59. As a manager, I want the Party's thinking map per Problem set (independent spread, convergence, collective blind spots, shared expectations and who differs, under pressure versus first read, credited versus picked strengths, the spread of reasons), so that I see how we read situations together.
60. As a manager, I want statements written as situations with a count and a time window ("In the last 3 conflict rooms, Ben kept his first read."), never traits, so that a few Sessions don't become a label.
61. As a manager, I want each pattern marked "early read" until it has three Sessions at its level, so that I weigh it correctly.
62. As a manager, I want patterns built across all rooms first, then by pressure, then by category, so that they mature in a realistic number of Sessions.
63. As a manager, I want collective blind spots shown only when 5 or more people voted, so that a small Party can't be singled out.
64. As a manager, I want pace shown as quick, steady or slow, never as times, so that noisy start times don't mislead.
65. As a manager, I want reference comparisons relabeled "Where the Party and the panel read it differently" and behind a toggle, so that a reference never reads as the right answer.
66. As a manager, I want "Where the Party moved under pressure: toward <domain>" in place of gap cover, so that nothing reads as a grade.
67. As a manager, I want the thinking map hidden in Presenting mode and absent from PDFs, emails and Gestalt files, so that sharing my screen is safe.
68. As a manager, I want the thinking map on each Crawler's Boss Rooms record and in Duel prep questions, so that it informs my Duels.
69. As a manager, I want Duel prep to suggest a Crawler's next vignette from my library by a local rule, so that individual data never goes to AI.
70. As a Crawler, I want the form to tell me the manager has a private view of patterns, so that nothing is hidden from me.

### Party read, next vignette, anchor and variety
71. As a manager, I want to export a Party read for a played Session with totals only (domain splits, top themes, agreement bands, option counts, reason-tag counts, history), so that I can use it with Copilot safely.
72. As a manager, I want the Party read to hold no names, Crawler IDs, individual answers, why text or debrief free text, and empty blind spots under 5 voters, so that no one can be picked out.
73. As a manager, I want "Draft next vignette" to fill a brief with the Party read, so that Copilot proposes the next Raid from the numbers.
74. As Copilot, I want to choose the target domain from the packet, explain it in two sentences and ask up to three questions, so that the manager sees why.
75. As a manager, I want to mark one Raid per Party as the anchor and rerun it each quarter, with the brief stopping while it is due, so that change stays visible.
76. As a manager, I want the next vignette never to press the same domain more than two vignettes in a row, so that the Party gets variety.
77. As a manager, I want every generated vignette to arrive as a draft or Loot box for my approval, so that I decide what my Party plays.
78. As Gestalt, I want to read Party read files the manager gives me and leave Raid drafts as Loot boxes, so that I help only through files.

### Group moments
79. As a Party, we want a random speaking order on each move, so that the first speakers don't always set the frame.
80. As a Party, we want a "What will this test next?" moment before each reaction, so that we anticipate together.
81. As a Party, we want a short debrief after each move and "Paths not taken" at the end, so that we learn from branches we didn't play.
82. As a Party, we want the vote 1 spread with no names before the round robin, so that everyone's independent read is visible at once.
83. As a Party, we want no names on any shared screen, so that we can state views freely.
84. As a Party, we want the boss to follow a locked script, so that reactions are fair and never improvised against us.

### Accessibility, wording and release
85. As a manager using a keyboard or screen reader, I want every control reachable and labeled, live updates announced politely, and the picker and paste box as canvas alternatives, so that I can build and run Raids without a mouse.
86. As a manager, I want every Boss Rooms screen to work at 390 px and respect Presenting mode, so that it works on a phone and on a shared screen.
87. As a manager, I want app wording that uses Party, Guild and Crawler and never "team", "called it", "most likely", "most dangerous", "deadly", "wrong", "gap covered", "sure and wrong" or "optimal", with plain wording outside the app, so that nothing grades people.
88. As a manager, I want v1.6.0 in What's new, the nav New tags and the handbook, so that I learn what changed.
89. As Gestalt, I want the auto-synced rulebook to list the new form questions, the reason tags, the three formats and the rule never to open the sessions file, so that I stay in step with Mordecai.
90. As a manager, I want GLOSSARY terms (Raid tree, decision point, branch, sequel, Normal, Heroic, Problem set, reason tag, thinking map, early read, Party read, anchor room) settled, so that wording stays consistent.

## Implementation Decisions

### Decided
- Why text: kept until the manager deletes it (per Session, delete all, or Session delete); no timed purge; each delete shows the "Clear Form responses" step (ADR 0010).
- Turn 2 reactions: one version. Walk a path: private screen only, disabled in Presenting mode. End early: only from a Turn 1 counteraction; an approach never goes straight to the Merge.

### Modules and interfaces
- **Raid tree module (pure, deep):** owns the tree model, validation, import, export, migration and versions. Interface: `validate(tree) → importerrors`, `importRaid(text) → { tree | null, errors }`, `exportRaid(tree) → text`, `migrate(v1.5 plan) → tree`, `newVersion(tree)`, `walk(tree, choices) → steps`. It replaces the v1.5.0 Raid-plan check. Stored through the existing Drive seam.
- **Tree model (encodes A1):** approaches `{id A–D, domain, text, goesTo → Turn 1 reaction}`; reactions `{id, turn 1|2, presses, source, normal, heroic ("" on Turn 2)}`; counteractions `{id, turn, afterReaction, domain, text, goesTo → Turn 2 reaction | MERGE (Turn 2: MERGE only)}`; merge `{source, text}`; up to 3 injects `{id, purpose, source, text}`; plus version and locked. The Room keeps its v1.5.0 fields; the importer maps `scenario` to the situation text and sets role to general.
- **Tolerant parser (inside the Raid tree module):** fences, smart quotes, trailing commas, BOM; unknown fields and length limits fail with rule IDs; no new packages.
- **Migration:** the v1.5.0 approach map becomes approach lines; likely/dangerous become normal/heroic; the shared counteraction options are copied after each reaction; Turn 2 reactions are copied from the Turn 1 targets; free-text sources map to the enum by keyword, else "Message" with a warning.
- **Session engine (extended):** moves stay `action`, `counter-1`, `counter-2`, `merge`; each move records tree version, reaction ID, version (normal|heroic) and tie split. The +20 end suggestion is removed; "gap cover" output becomes "moved toward <domain>".
- **Vote-reader seam (extended):** learns the new optional questions from the test vote; absent questions read as "not asked". Approach questions are retitled "Most like me (optional)" and "Least like me (optional)" (K6); existing forms need a new test vote.
- **Reason tagger (pure):** fixed keyword rules → tag set or untagged, plus matches-picks; same input gives the same output.
- **Why-text store:** inside the sessions file; per-Session delete, delete all, delete with Session; tags kept.
- **Thinking-map and Party read module (pure, deep):** over session data → Crawler statements, Party statements and the Party read packet. Statements carry count and window; "early read" under 3 Sessions; blind spots need 5 voters; pace bands; pattern levels all → pressure → category.
- **Agreement band (encodes A4):** reuse the engine's Kendall W labels: Strong at W ≥ 0.5, Mixed at W ≥ 0.3, else Scattered; "Too few" when W can't be computed (fewer than 2 votes) or fewer than 6 counted votes. Blind spots keep their own 5-voter floor (K12).
- **Party read numbers:** domain splits are integers that sum to 100 (largest remainder); median certainty rounds half up; reason tags count vote 2 why lines (a line may carry several tags); shift is the v1.5.0 shift as a percentage; move IDs map from the engine's move IDs.
- **Briefs:** filled from templates with placeholders; the lint skips only the banned list inside them.
- **Wording lint:** one list for UI strings, generated statements, briefs and imported text.
- **Formats (ADR 0007):** `mordecai.raid/1`, `mordecai.partyread/1`, `mordecai.importerrors/1`. Category is an enum of the repo's 8 Room category IDs (K1). Before shape checks, the importer maps category labels and the alias "Critical escalation" to their IDs; it reports the mapping as a note, not an error.

### Decided at the checkpoint (owner, 2026-10-29)
- C1 vote 1 spread, no names, before the round robin: on.
- C2 reaction variants: off. No `variants` field; `mordecai.raid/1` stays.
- C3 Red Cell stakeholder goals: dropped. No Red Cell exists in the repo.
- C4 "What will this situation test next?": asked at the action's vote 1.
- C5 "Which approach will most of the group pick?": off. `predictedMostPicked` is empty and `questionsAsked.prediction` is false; the surprisingly-popular and false-consensus statements are not built. Anticipation statements stay (they use C4).
- C6 pattern levels: on (all rooms, then pressure, then category).
- C7a the form says the manager has a private view of patterns: wording only.
- C7b Crawler self-view and note: off (ADR 0009 rejected).
- C8 references and Matchup: keep both; relabel any reference comparison "Where the Party and the panel read it differently" (Consensus: "…the Party and other Parties…"); behind a manager toggle.
- C9 / open question 2 why text in the Private export: excluded by default; opt-in per export; the file is marked Confidential (ADR 0010).
- K1 categories: the repo's 8 Room category IDs are the enum. The importer maps the label and the alias "Critical escalation" to `customer-escalation` ("Customer escalation").
- K6 approach questions retitled "Most like me (optional)" and "Least like me (optional)"; internal likely/dangerous renamed normal/heroic; existing forms need a new test vote.
- K12 blind spots need 5 voters; this is separate from the 6-vote few-voters threshold.

## Testing Decisions

A good test checks external behaviour through a public interface: given inputs, it asserts what a manager, Crawler or file would see. It does not assert internals. Generator suites over many generated profiles are preferred to hand cases.

### Test seams (prefer existing, highest possible, fewest)
1. **Raid tree module** (validate, import, export, versions), with storage behind the existing Drive seam and the memory adapter.
2. **Thinking-map and Party read module** over session data.
3. **Vote-reader seam**, extended for the new questions.
4. **End-to-end specs** for the builder and the live Raid, with connector mocks.

### What each seam covers
- Seam 1: the owner's example Raid imports (its "Critical escalation" category maps to `customer-escalation`), validates clean and exports identically; each single mutation fails with its named rule ID; shared-reaction and tie rules; tolerant-parser cases pass; unknown fields and over-long text fail; v1.5.0 migration; versions never overwrite; wording lint.
- Seam 2: statements across generated Parties of 1–50, Top 5 and All 34, every domain mix and Unicode names: no undefined values, no trait wording, "early read" labels. Deterministic tagging with untagged. Why-text delete tests: per Session, delete all and Session delete remove text, keep tags and remove quotes, and the live read falls back to tags. Party read privacy: inject names and why text and assert none leave; blind spots are empty under 5; the packet matches the schema.
- Seam 3: forms with and without the new questions; the test vote learns them; retitled approach questions.
- Seam 4: build a Raid by picker, by drag where testable, and by paste; play Turn 1, Turn 2 and the Merge with 8 mock voters, the new questions and a tie; the thinking map; Presenting hides it; why-text delete with the "Clear Form responses" step; the Share export has no names or text; 390 px; the time budget.
- Visual inspection at 390, 900 and 1280 px: builder (guided mode, canvas, panel), Walk a path, played path, thinking map, Presenting mode. Record what was checked; fix defects before closing a slice.

### Prior art
- The Boss Rooms engine generator suite and its worked example.
- The vote-reader suite.
- The Drive memory adapter suite.
- The ingest suite (tolerant parsing of messy input).
- The split end-to-end specs with connector mocks.

## Out of Scope

- Red Cell and stakeholder goals (C3 dropped).
- Reaction variants (C2 off) and `mordecai.raid/2`.
- The prediction question and its statements (C5 off).
- Crawler self-view of the record (C7b off; ADR 0009 rejected).
- Any AI call from the app, and calling Gestalt.
- Automated SharePoint setup (ADR 0005).
- New packages.
- Time-based purge of why text, and a retention-period choice.
- Using Boss Rooms data for evaluation (reviews, hiring, promotion, pay).
- Publishing or sharing without the owner's explicit "publish" or "share".

## Further Notes

- Release note for v1.6.0 (ticket 11, for ticket 10 to add to RELEASES): **Focus mode**: open a section and the rest of the page fades so it stands out. Esc, Show everything or clicking another section changes it; turn it off with the Focus mode switch in the top bar. Off while presenting. To: "/".

- Tickets: 10 tracer-bullet slices (tree core; Copilot round trip; live Raid; capture; why text; thinking map; feedback loop; canvas; group moments; release) with blocking edges.
- The goal is understanding how people read situations, never the best answer. Use "reads situations", never "how they think".
- Small Parties produce small counts in the Party read (for example one vote for an option); the manager should know a count of 1 can point to a person.

### Appendix: reconciliation with the repo (the repo wins)

#### Checkpoint items (all decided)
| # | Item | Decision (owner, 2026-10-29) |
| --- | --- | --- |
| C1 | Vote 1 spread, no names, before the round robin | On |
| C2 | Reaction variants (`mordecai.raid/2`) | Off |
| C3 | Red Cell stakeholder goals | Dropped; no Red Cell in the repo |
| C4 | When to ask "What will this test next?" | Vote 1 |
| C5 | "Which approach will most of the group pick?" | Off |
| C6 | Pattern levels: all, pressure, category | On |
| C7a | Form says the manager has a private view | Wording only |
| C7b | Crawler self-view and note (ADR 0009) | Off; ADR 0009 rejected |
| C8 | References and Matchup | Keep both; relabel; manager toggle |
| C9 | Why text in the Private export (ADR 0010) | Opt-in per export, Confidential; ADR 0010 accepted |

#### [ASSUME] items
| ID | Prompt | Repo | Action |
| --- | --- | --- | --- |
| A1 | Each reaction has its own 4-option counteraction vote; Turn 1 options → Turn 2 reaction or MERGE; Turn 2 → MERGE. | v1.5.0 has ONE shared `counterOptions` set (4, A–D with domains) and ONE `map`; `startCounter` reuses the Turn 1 map for Turn 2, so Turn 2 reactions are Turn 1 reactions. A Turn 2 counteraction vote (`counter-2`) exists. | Keep the schema (owner wants own Turn 2 reactions). Migrate v1.5.0 Raids. Add "Turn 2 counteraction options" to guided mode. |
| A2 | Template fields involved, stakes, success, constraints. | Match. The situation field is `happening`, not `scenario`; Room also has `role`. | Keep `scenario` in the schema; importer maps to `happening`; `role` defaults to `general`. Owner may prefer renaming in x1.2. |
| A3 | Sources: 8-value enum. | `ReactionSet.source` is free text ("Email from the CIO"). No enum. | Keep the enum; migrate by keyword; warn on fallback. |
| A4 | Agreement band Strong, Mixed, Scattered, Too few. | `AgreementLabel` = Strong (W ≥ 0.5), Mixed (W ≥ 0.3), Scattered; null under 2 votes; `fewVoters` under 6. "Too few" is not a label. | Map "Too few" to null or fewer than 6 votes. |
| A5 | One Session, at most 3 moves. | Moves `action`, `counter-1`, `counter-2` (+ `merge`); turns capped at 2. | Matches. `moveId` maps to these IDs (the example uses M1, M2). |

#### Conflicts
| # | Prompt / package | Repo | Proposal |
| --- | --- | --- | --- |
| K1 | Examples use category "Critical escalation"; prompt says the 8 categories are in GLOSSARY.md. | GLOSSARY.md does not list them. Code: 8 `RoomCategory` IDs; label "Customer escalation". | Decided: enum = repo IDs; importer maps \"Critical escalation\" → `customer-escalation`. |
| K2 | Next-vignette brief step 5: "most likely approach". | Banned term (section 8.2). | x1.1: "the approach the group is expected to pick". |
| K3 | Draft-raid brief banned list omits "optimal". | Section 8.2 includes it. | x1.1 adds it. |
| K4 | Guided-mode order omits Turn 2 counteraction options. | v1.5.0 plays `counter-2`; schema A1 needs them. | Add the stage. |
| K5 | `end-early-turn1` text: "A Turn 1 reaction cannot go straight to the Merge." | Schema reactions have no `goesTo`; v1.5.0 `startMerge` may follow any move. | Rule = approach `goesTo` ≠ MERGE; Turn 1 counteraction → MERGE is allowed. Example passes. |
| K6 | Approach question means "like me"; "most likely" banned. | Form titles "Most likely to do (optional)"/"Least likely to do (optional)"; GLOSSARY "Approach round"; v1.5.0 spec line 341; crawler-record spec; ticket 17 says "most likely"/"most dangerous"; code sets `likely`/`dangerous`. | Decided: retitle \"Most/Least like me (optional)\"; new test vote; rename internal sets; update GLOSSARY. |
| K7 | Drop "gap covered" and the +20 suggestion. | GLOSSARY "Gap cover"; `raidMetrics.suggestEnd` at `raidEnd: 20`; v1.5.0 story 68; announcer "GAP COVERED!"; achievement `counterpunch` (`gapCover >= 20`). | Remove suggestion and line; replace achievement trigger; GLOSSARY → "Where the Party moved under pressure". |
| K8 | Use "reads situations", never "how they think". | GLOSSARY "Thinking map: how a Crawler … thinks"; "Reason tags … describes thinking"; ADR 0006 "how each crawler and the Party think". | Reword GLOSSARY in S10; ADR 0006 wording noted, not edited (accepted ADR). |
| K9 | Why text saved privately (ADR 0006). | Code: `boss-types.ts` says why text "lives in session memory"; `RawResponse.why` not saved. ADR 0006 is accepted but not built. | S5 builds it. |
| K10 | ADR 0006 "replaces part of 0004". | ADR 0004 front matter: "superseded by ADR-0006" (whole). | Amend 0004 status to "partly superseded". |
| K11a | Owner decided why text is kept until deleted. | ADR 0006: deleted after one quarter; its consequence sets the form wording "up to a quarter". | Decided: keep until deleted (ADR 0010 accepted). |
| K11 | Open Q2 recommendation: no why text in Private export by default. | ADR 0006 allows the Private export. | Decided: opt-in per export, Confidential (ADR 0010 accepted). |
| K12 | Blind spots need 5 voters. | `minVoters` = 6 for the few-voters flag. | Decided: blind spots need 5 voters, separate from the 6-vote threshold. |
| K13 | Package: briefs "next to Gestalt's files"; examples in test fixtures. | Owner instruction: `docs/specs/briefs/`, `docs/specs/examples/`. | Follow owner; copy to fixtures in ticket 01. |
| K15 | Prompt section 1 says "raise at checkpoint (section 10)". | Checkpoint is section 15.4. | Typo. |
| K16 | Example Party read sets `prediction: true` and fills `predictedMostPicked`. | C5 is off. | Decided: C5 off, so packets have `predictedMostPicked: []` and `prediction: false`. The owner's file stays verbatim as a with-C5 example. |
| K17 | Party read: `certaintyMedian` integer, `reasonTags` vote unspecified, counts of 1 in small Parties. | No repo rule. | Decisions above; ADR 0008 notes small-count risk. |
