# Spec: Boss Rooms (Mordecai v1.5.0)

Status: Approved 2026-10-27 · Owner: Justin McFarland · Labels: ready-for-agent
Sources: grilling decisions Q1–Q32, Proposal 3.0, and the approved fixes (Q22–Q32). Proposal 3.1 (the approver-facing document) is generated from this spec.

Vocabulary used throughout (the app's domain language): Party (the manager's group), Guild (a group inside it), Crawler (a person), Duel (1:1), Battle (meeting), Quest (growth goal), Alliance (partnership), Loot box (Gestalt's suggestion), Dungeon extras (the game layer switch), the System (the announcer). New terms: Boss Room (a scenario), Session (one run of a room), Loadout (one vote: #1, #2, #3), Bestiary (what the work calls on), Gap map, Matchup, Approach round, Reference, Raid, Red Cell, Presenting mode, Developed cover, Contested, Load risk, Outcome log.

## Problem Statement

Managers want to know which CliftonStrengths their Party's work actually calls on, and who in the Party is the best fit to lead each kind of situation. With that, they can build development programs led by crawlers strong in those themes, and assign work fairly.

The exercise itself is simple: show a common scenario, talk about it, have everyone vote on the top 3 strengths, discuss the results. What has failed in practice:
- Getting everyone to vote in one shared place, privately, without seeing each other's votes first.
- Storing votes centrally and making sense of them afterward, across many sessions and Parties.
- Turning votes into fair, explainable decisions about who leads, who supports and who learns, without misusing CliftonStrengths as a selection or ranking tool.

Earlier attempts (shared spreadsheets, meeting polls, standalone forms) left data scattered, visible too early, or impossible to analyze.

## Solution

Boss Rooms is a new Tactics tab in Mordecai. A manager runs a Boss Room (a scenario) live with their Party or a Guild:
1. Everyone reads the room in silence.
2. Each crawler casts a private Loadout (#1, #2, #3 from all 34 strengths) with a one-line why, optionally rates "Want to lead this?" and picks the approach they would most and least likely take.
3. The why lines appear on screen without names; each crawler speaks once, then the Party discusses, and the manager speaks last.
4. Everyone votes again privately.
5. Mordecai reveals the Party's Loadout: #3, #2, #1, the domain split, the shift between votes, agreement, Contested flags, and how the room compares with its reference.

Votes arrive through a Microsoft Form each manager duplicates from the Boss Rooms template (or a SharePoint list the manager sets up). Mordecai assigns each response to the vote window that was open when it arrived, so voters never pick a session or a round.

Across sessions, Mordecai turns votes into:
- **Bestiary:** what the work calls on, by category, role and Guild, weighted toward recent sessions, with a bias-adjusted view and an "Under pressure" view from Raids.
- **Gap map:** demand against natural supply (Top 5) plus developed cover (completed Quests), with Covered, Critical gap, Untapped and Low priority zones and a domain view.
- **Matchup (manager only):** evidence for Lead, Support and Stretch candidates, with no score, a watch-out, a checklist and load-risk flags. Decisions and outcomes are logged.
- **Development plan:** Guides and Learners for each critical gap, with one-click Quests and Alliances and a Battle exercise.

Raids run a room as a wargame: action, a locked reaction, counteraction, up to two turns, a shared merge phase and an after-action review.

Everything about individuals stays private to the manager. Only totals, with no names, can be shared, to Gestalt and optionally to a combined Bestiary with other Parties. Gestalt drafts rooms, references and Raid inject lists, and reviews rooms, as loot boxes the manager claims.

## User Stories

### Setup and vote source
1. As a manager, I want to open Boss Rooms from Tactics, so that the exercise sits with my other leadership tools.
2. As a manager setting up for the first time, I want Mordecai to walk me through duplicating the Boss Rooms template form, so that I can start without building a form.
3. As a manager, I want to paste my form's link and have Mordecai confirm it can read the form and that its questions match the template, so that I know votes will come through before I run a session.
4. As a manager without access to the template link, I want step-by-step instructions to build the form myself, so that I'm never blocked.
5. As a manager who prefers SharePoint, I want guided steps to create a Loadouts list, turn on "see only your own items" and give voters Contribute, so that votes live in a list I own.
6. As a manager using the SharePoint option, I want Mordecai to check the list's columns and tell me which settings I must confirm by hand, so that I don't expose votes by accident.
7. As a manager, I want Mordecai to say plainly when my organization doesn't let apps create sites or lists, so that I understand why setup is guided.
8. As a manager, I want to approve the Microsoft Forms, Excel and SharePoint connections once, so that Mordecai can read my votes from then on.
9. As a manager, I want Mordecai to read my form's live Excel workbook when it can't read responses directly, so that votes still arrive.
10. As a manager, I want to choose whether my session totals join a shared Bestiary list, so that I control whether my Party's demand rolls up with other Parties.

### Rooms and the library
11. As a manager, I want to pick my Party's role (Customer success, Sales, Engineering, Support and operations, Program and product management, People leadership or General) and get a starter pack of 10–12 rooms, so that I start with relevant scenarios.
12. As a manager, I want each room to have a work category, so that the Bestiary shows what each kind of situation calls on.
13. As a manager, I want to write my own room in the template (title, what's happening, who's involved, stakes and time horizon, what success looks like, constraints), so that I can use real, anonymized incidents.
14. As a manager, I want Mordecai to check my room against the authoring standard as I write, so that rooms don't lead voters to an answer.
15. As a manager, I want theme names that are also everyday words (Focus, Command, Input) flagged for me to confirm rather than rejected, so that ordinary writing isn't blocked.
16. As a manager, I want to send a room to Gestalt for a judgment review ("no right answer", "doesn't point to a strength") and get the result back as a loot box, so that I get a second opinion on what software can't check.
17. As a manager, I want to see whether my pack covers different pressures (time, ambiguity, conflict, resource limits, failure and recovery, opportunity, ethics, change), so that my Bestiary isn't skewed toward one kind of situation.
18. As a manager, I want to add four approach options to a room, one per domain, so that the Approach round has credible choices.
19. As a manager, I want to edit, duplicate, archive and delete rooms, so that my library stays current.
20. As a manager, I want editing a starter room's scenario to make my own copy, so that comparisons with other Parties that ran the original stay fair.
21. As a manager, I want to set a room's type (Single or Raid) and reference type (Judgment, Consensus or none), so that I control how results are checked.

### References
22. As a manager, I want to invite 3–5 panel members (peer managers or top performers) to vote on a room before my session, so that I have a Judgment reference.
23. As a panel member, I want to vote with the same form during the panel window, so that my reference vote is independent of the room.
24. As a manager, I want panel votes kept out of my Party's demand and hidden until the reveal, so that the reference doesn't bias the room.
25. As a manager without a panel, I want to use a Gestalt-drafted reference labeled "Judgment (Gestalt draft, approved by you)", so that I still have a labeled check while knowing it isn't a panel.
26. As a manager, I want a Consensus reference from other Parties' pooled vote 2 for the same room (3 or more Parties in the shared Bestiary), so that I can compare my Party with peers.
27. As a manager, I want the reveal to name the reference type it used, so that nobody mistakes it for a correct answer.

### Running a session
28. As a manager, I want to start a session for my whole Party or a Guild, so that participants and supply match the group.
29. As a manager, I want Presenting mode on whenever a session is live, so that private information never appears on a shared screen.
30. As a manager, I want the room shown large for a 2-minute silent read with a visible timer, so that everyone thinks independently first.
31. As a manager, I want the vote link and a QR code on screen, so that crawlers can vote from a laptop or phone.
32. As a manager, I want the shared screen to show the 34 themes grouped by domain, in a group order that rotates each session, with one-line descriptions, so that voters aren't steered by list order.
33. As a crawler, I want a short form with three dropdowns, a one-line why, an optional want-to-lead rating and the approaches I'd most and least likely take, so that voting takes under a minute (under two with the optional questions).
34. As a crawler, I want the form to say plainly that the room sees totals and why lines without names, and my manager sees my answers and may use them to help match people to work, so that I know how my answers are used.
35. As a crawler, I want my vote hidden from other crawlers until the reveal, so that I'm neither influenced nor influencing.
36. As a manager, I want to see "n of m loadouts locked in" count up, so that I know when to close the vote.
37. As a manager, I want each response assigned to the vote window open when it arrived, so that the form never asks "vote 1 or vote 2?".
38. As a manager, I want a crawler's latest response in a window to count, so that a crawler can fix a mistake by voting again.
39. As a manager, I want a response that picks the same theme twice flagged and left out, with a prompt on screen to resubmit, so that every counted vote is worth six points.
40. As a manager, I want responses that arrive outside any window held for me to assign or delete, so that nothing is silently lost or miscounted.
41. As a manager, I want votes from people outside the group counted toward demand but not supply, and labeled, so that guests can join without skewing supply.
42. As a manager, I want to vote myself if I choose, with my vote flagged and excludable and never in my own Matchup, so that my view doesn't dominate.
43. As a manager, I want the why lines shown without names during the round robin, so that each crawler speaks once in turn from their own line.
44. As a manager, I want the discussion step to remind me to speak last, so that I don't anchor the Party.
45. As a manager, I want to open vote 2 on the same form, so that crawlers vote privately again after the discussion.
46. As a manager, I want to close voting and reveal when I'm ready, even if not everyone has voted, so that the session keeps moving.
47. As a manager, I want responses changed or sent after the reveal excluded and flagged, so that results can't change after the fact.
48. As a manager, I want a clock for each step that I can extend or skip, so that the session stays on time.

### Reveal
49. As a manager, I want the reveal to count down #3, #2, #1 with points, so that the result lands as a moment.
50. As a manager, I want the domain split as four percentages that always add up to 100, so that the Party sees which kinds of strengths the situation draws on.
51. As a manager, I want the shift from vote 1 to vote 2 and which themes gained or lost points, so that we see whether the discussion changed minds.
52. As a manager, I want agreement shown as Strong, Mixed or Scattered, with a warning under 6 voters, so that I know how much to trust the result.
53. As a manager, I want Contested shown when the top two themes are within 5% of the room's points, or the top two approaches are within one vote, so that we discuss a real tradeoff instead of crowning a winner.
54. As a manager, I want the biggest differences between the room and the reference listed first, so that discussion focuses where it matters.
55. As a manager, I want the approach result (most likely to do), and to choose when approaches tie, so that Raids can branch.
56. As a manager, I want "Also picked" themes listed below the top 3, so that strong minority views are visible.
57. As a manager, I want discussion prompts after the reveal, so that I can lead the debrief.
58. As a manager, I want Scattered rooms flagged as ambiguous and kept out of Matchup until rerun or rewritten, so that I don't act on noise.
59. As a manager with Dungeon extras on, I want the System to announce the open, the countdown, the reveal and the close in its voice, and plain wording when extras are off, so that sessions are fun without being forced to be.

### Raids
60. As a manager, I want to run a room as a Raid (action, reaction, counteraction), so that the Party practices adapting when the situation pushes back.
61. As a manager, I want each approach to have a reaction written in advance, each pressing the domain that approach neglects (two approaches may share one, at most three distinct per move), so that reactions test real gaps.
62. As a manager, I want two versions of each reaction (Normal and Heroic), with Normal used first, so that reruns can raise the stakes.
63. As a manager, I want the inject list locked before the Raid opens, so that I can't soften reactions in the moment.
64. As a manager, I want contingency injects that speed up, slow down or redirect, so that I can manage time without changing the reaction.
65. As a manager, I want the reaction released from a realistic source (an email, a call), so that the Raid feels real.
66. As a manager, I want each move to run the same silent vote, round robin, discussion and private vote on a 10-minute clock, so that a 1-turn Raid fits in 40 minutes and 2 turns in 60.
67. As a manager, I want adaptation (how much domain weight moved from action to counteraction) and gap cover (how much the pressed domain rose), so that I see whether the Party answered the pressure.
68. As a manager, I want Mordecai to suggest ending the Raid when gap cover reaches +20 points, while I decide, so that we don't play turns we don't need.
69. As a manager, I want every branch to merge at a shared phase, so that Parties can be compared fairly.
70. As a manager, I want an after-action review (planned, happened, why, sustain, improve) with the branches we didn't take, so that the lesson sticks.
71. As a manager, I want Gestalt to draft a Raid's inject list as a loot box I edit and lock, so that writing a Raid is fast.

### Bestiary
72. As a manager, I want the Bestiary to rank strengths by points and by pick rate across sessions, so that I see what the work calls on.
73. As a manager, I want to filter the Bestiary by category, role and Guild, so that I see demand for each kind of situation.
74. As a manager, I want sessions older than two quarters to count half by default, so that recent work weighs more.
75. As a manager, I want a bias-adjusted view where picks in a voter's own Top 5 count half, so that "the work needs it" is separated from "I'd do it my way".
76. As a manager, I want the self-bias rate shown, so that I can discuss it with the Party.
77. As a manager, I want trends when a room is rerun, so that I see how demand shifts after changes.
78. As a manager, I want an "Under pressure" view built from Raid counteractions, so that I see what the Party reaches for when things push back.
79. As a manager, I want confidence (Good, Fair or Too few to call) with the sessions and votes behind it, so that I don't over-read early results.
80. As a manager who opts in, I want a combined Bestiary of demand from every Party sharing the same Bestiary list, so that patterns show at skip-level or org level without sharing individual answers.
81. As a leader viewing a combined Bestiary, I want to filter by role and category, so that different roles don't blur together.

### Gap map
82. As a manager, I want every strength placed as Covered, Critical gap, Untapped or Low priority, so that I can decide where to invest.
83. As a manager, I want natural supply (Top 5) and developed cover (completed Quests leading with the theme) shown separately, so that growth is visible without pretending ranks changed.
84. As a manager, I want a domain view of the same map, so that a domain with no strong owner stands out.
85. As a manager running a room for a Guild, I want supply and Matchup to compare against the Guild, with a whole-Party toggle, so that the analysis matches the group.
86. As a manager, I want crawlers with only a Top 5 report compared fairly with All 34 crawlers (supply counts Top 5 for everyone), so that partial reports don't distort the map.

### Matchup
87. As a manager, I want Matchup available only after the session, outside Presenting mode, so that evidence about individuals never reaches a shared screen.
88. As a manager, I want Lead candidates with the evidence behind each (self-nomination, the room's top themes in their Top 5 or growth zone, their approach pick, logged outcomes), so that I can choose fairly.
89. As a manager, I want Support suggestions (a Top 5 theme in a top room domain the Lead's Top 5 doesn't cover), so that the pair covers the room.
90. As a manager, I want Stretch suggestions (a top room theme ranked 6–17 plus want to lead 4–5), always paired with a guide, so that development happens on real work.
91. As a manager, I want a watch-out (the domain the room weighted least, or the one a Raid reaction pressed), so that I plan for the gap.
92. As a manager, I want no fit score, and the words "less natural" instead of "can't", so that strengths are never used to rank or limit people.
93. As a manager, I want "partial data" shown for crawlers with only a Top 5 report, so that I know what I'm missing.
94. As a manager, I want a checklist on every Matchup (skills, experience, workload, customer relationships, development goals), so that strengths stay one input among several.
95. As a manager, I want Matchup only when the room has at least 6 votes and agreement isn't Scattered, so that I don't act on thin evidence.
96. As a manager, I want to record my decision (Lead, Support, Stretch), so that it feeds This week, Lead this week and the Character sheet.
97. As a manager, I want a load-risk flag when one crawler is Lead or Support in 3 or more room categories, so that I don't create a single point of failure.
98. As a manager, I want to log how the work went (went well, mixed, poor) in an Outcome log, so that I see how often my Matchups work.

### Development plan
99. As a manager, I want Guides (Top 5) and Learners (ranks 6–17, ordered by rank, then by want-to-lead) for each critical gap, so that development is led by crawlers strong in the theme.
100. As a manager, I want "All 34 report needed" shown for crawlers with only a Top 5 report, so that I know whom to ask for a full report.
101. As a manager, I want one click to start a pre-filled Quest for a learner and to form a guide–learner Alliance, so that the plan becomes action.
102. As a manager, I want Stretch picks turned into ready-made Quests paired with a guide, so that I don't retype them.
103. As a manager, I want a suggested Battle (meeting) exercise for each gap, so that the Party practices together.

### Exports
104. As a manager, I want a Share export (totals, demand, gap map and plan, with no individual answers, names or Matchups), so that I can send results to my own manager safely.
105. As a manager, I want a Private export (everything, marked confidential), so that I can keep my own records.

### Across Mordecai
106. As a manager, I want a Bestiary summary on the Party page (top demanded strengths and domains, critical gaps), closed by default with a one-line summary, so that it's visible without crowding the page.
107. As a manager, I want This week to show sessions waiting for a reveal, Matchups waiting for a decision, rooms due for a rerun and gap actions or Stretch Quests not yet started, so that follow-through is visible.
108. As a manager, I want Lead this week to turn gaps into Model · Coach · Care moves, and accepted Leads into Model moves (the Lead narrates their approach), so that results shape my week.
109. As a manager, I want each Character sheet to show which of the crawler's strengths the Party picks most, where they could guide others and the room categories they've led, and never how they voted, their want-to-lead or their approach, so that it's useful without exposing them.
110. As a manager, I want guiding a development area to count as Assist or Combo impact in Connect prep, with Matchup evidence never included, so that guiding is recognized fairly.
111. As a manager, I want Boss Rooms to follow the Guild I'm viewing, so that it works like the rest of Mordecai.
112. As a manager, I want What's new to announce v1.5.0, and the handbook and glossary to explain the new terms, so that I can learn the feature.
113. As a manager, I want achievements (First Boss Room, Hive Mind, Full Clear, Called Shot, Counterpunch), so that the game layer rewards the habit.

### Gestalt
114. As Gestalt, I want the rulebook to describe Boss Rooms (terms, scoring, privacy and the loot formats for room drafts, references, inject lists and reviews), so that I speak the same language as the app.
115. As Gestalt, I want a totals file with no names, so that I can coach on results without seeing individual answers.
116. As a manager, I want Gestalt's room drafts, reference drafts, inject lists and reviews to arrive as loot boxes I claim into the editor, so that AI help is always reviewed by me.

### Privacy and data
117. As a crawler, I want my individual answers never shown to Gestalt, other crawlers, other managers or my own Character sheet, so that I can answer honestly.
118. As a manager, I want deleting a session to delete its votes from Mordecai and from my SharePoint list, and to tell me how to delete the matching responses in Forms, so that deletion is complete.
119. As a manager, I want deleting a room to delete all its sessions, so that nothing orphaned remains.
120. As a manager, I want why text kept out of Mordecai's saved files and read from the vote source only when shown, so that free text isn't copied around.
121. As an organization, we want the app to state that Boss Rooms data is not for performance review, hiring, promotion or pay, so that it stays a development tool.

### Accessibility and quality
122. As a manager using a keyboard or screen reader, I want every step (timers, live count, countdown, reveal, Matchup) operable and announced, so that the feature is accessible.
123. As a crawler on a phone, I want the form easy to use on a small screen, so that I can vote anywhere.
124. As a manager on a laptop or small screen, I want the hub, session and reveal to fit, so that I can run a session from anywhere.
125. As a manager, I want clear errors that name the connection and the next step when something fails, so that I can fix it myself.

## Implementation Decisions

### Platform facts that shape the design
- In this organization, data policy blocks the SharePoint connector's "Send an HTTP request" and "Grant access" actions. The app has no other way to create sites, lists or columns, change list settings or set permissions. It can read, create, update and delete items in lists that already exist. All SharePoint setup is therefore guided, never automatic.
- Microsoft Forms, Excel Online (Business) and SharePoint item operations are allowed. Forms offers "Get form details", "Get questions" and "Get response details" (by response number). There is no list-responses action in the app, so responses are read by response number. Slice 1 must confirm that numbers are sequential; otherwise Mordecai reads the form's live Excel workbook ("List rows present in a table").
- Mordecai cannot call Gestalt in the app; the Copilot Studio action doesn't support Gestalt's agent type. All Gestalt help is asynchronous, through loot boxes and OneDrive files.
- Package changes are not allowed. Excel export uses the existing spreadsheet library; QR codes use the existing barcode library's QR writer, added to the one module allowed to use that library.

### Module plan
1. **Boss Rooms engine (new, pure, deep):** one module with a small interface over plain data and no connector or UI code. It owns:
   - assigning responses to windows and validating them;
   - every score and label in the Appendix;
   - Bestiary aggregation, gap map, Matchup evidence and the development plan;
   - Raid metrics and branching;
   - the mechanical authoring checks;
   - the totals payload.
   Its interface is a handful of functions:
   - assign responses (session + raw responses → counted loadouts, flags, held responses);
   - reveal of (counted loadouts + roster + reference → the reveal);
   - Bestiary of (sessions + roster + group + options → demand, pick rate, confidence, trends, Under pressure);
   - gap map of (Bestiary + group supply + developed cover → zones, domain view);
   - Matchup of (session + reveal + roster + outcome log → evidence, never a score);
   - plan of (gap map + roster + Matchups → Guides, Learners, ready-made Quests and Alliances);
   - Raid of (phases + reveals → branch, adaptation, gap cover, suggestion to end);
   - check room (room + names to avoid → findings);
   - totals of (session reveal → a totals row with no names).
2. **Boss Rooms content (new):**
   - Seven role packs of 10–12 starter rooms each. Each room has a stable key, category, pressure tags and four approach options (one per domain).
   - The domain cue-word list, the common-word theme allowlist and the one-line theme descriptions (reusing existing theme copy where it exists).
   - Starter text follows the app's wording rules (no "team"; for example "two engineering groups").
3. **Boss Rooms store (new):** reads and writes three OneDrive files in the existing data folder, using the existing JSON helpers (re-read before write). Boss Rooms settings are added to the existing settings file.
4. **Vote sources (new adapters):** Forms, Excel and SharePoint list, each normalizing to one response shape. Also the shared Bestiary list adapter.
5. **Boss Rooms UI (new):** the hub (library, sessions, setup, Bestiary, gap map, plan), the room editor, the live session in Presenting mode, Matchup, and exports.
6. **Existing modules extended:**
   - Tactics tabs gain "Boss Rooms (scenario voting)".
   - The routes list gains the live-session and Matchup routes.
   - This week gains new item kinds.
   - Lead this week, Character sheet groups, Connect prep, the Party page and Guild scope gain their integrations (see "Integration points").
   - Achievements gain five entries, and the announcer gains new pools.
   - Loot gains four kinds; the features list, data files list, glossary, handbook, versions (v1.5.0) and the rulebook are updated.

### Data contracts
All structured data is private to the manager unless stated. Free text from voters (why lines) is never persisted. It is read from the vote source when shown, and kept in session memory only.

- **Room** (library):
  - key: stable for starter rooms; custom rooms get a new key. Editing a starter room's scenario forks a custom copy that records "based on".
  - source: starter, custom or Gestalt.
  - title, category, role, pressure tags.
  - what's happening (60–120 words), who's involved, stakes and time horizon, what success looks like, constraints.
  - approach options: A–D, each with text and a hidden domain.
  - type: Single or Raid. Reference type: Judgment, Consensus or none.
  - reference summary: theme points, top 3 with one-line reasons, a phase note, and a label (panel or Gestalt draft).
  - Raid phases (below), archived flag.
- **Session:**
  - id, room key and a snapshot of the room, so later edits don't change history.
  - group (Party or Guild) and a snapshot of its members.
  - date and settings: want-to-lead on or off, Approach round on or off, manager votes on or off, Presenting on.
  - windows: panel, vote 1 and vote 2 for each move, each with open and close times.
  - status: draft, panel, read, vote 1, round robin, discussion, vote 2, revealed, Raid moves, merge, review, closed.
  - the approach display order (shuffled per session) and the theme-group order (rotated per session).
  - the chosen approach per move and any tie-break, the Raid path, and whether it ended early.
  - the after-action review (manager's text), Matchup decisions and Outcome log entries.
- **Response** (normalized from any source):
  - source and source reference: form response number, list item ID or workbook row.
  - voter: their sign-in address from the form or list.
  - submitted time; modified time for lists.
  - three picks (theme names); why (session memory only); want to lead (1–5 or blank); most likely and least likely (A–D or blank).
- **Counted loadout** (persisted, structured only): session, window, voter, picks, want to lead, approach picks, and flags: guest, manager, panel, duplicate, late, changed after reveal.
- **Phase** (Raids):
  - id, turn (1–2), move type (action, reaction, counteraction or merge), parent phase.
  - approach-to-reaction map (four approaches onto at most three reactions).
  - for each reaction: a Normal and a Heroic version, each with inject text, source and the domain it presses.
  - contingency injects, approach options for counteraction moves, and a locked flag.
- **Totals row** (no names):
  - a random session key, room key and title, category, role, date, voter count, move type (action or counteraction);
  - points for all 34 themes, domain split, agreement, shift, Contested, reference type.

OneDrive files, in the existing data folder:

| File | Contents | Gestalt |
|---|---|---|
| boss-rooms.json | Room library and reference summaries; no names | Read |
| boss-sessions.json | Sessions, counted loadouts, panel loadouts, Matchup decisions, Outcome log, held responses | Never |
| boss-rooms-totals.json | Totals rows | Read |
| team-settings.json (existing) | Gains Boss Rooms settings: vote source (form link and ID, workbook, or site and list), shared Bestiary list, role pack, threshold overrides | Unchanged rule: party stage and Connect dates only |

The data files list and the rulebook list these files and Gestalt's access, and the rulebook says Gestalt must never open boss-sessions.json.

### Vote collection
- **Template form** (plain wording, because it's seen outside the app):
  - Exact question titles: "Strength #1", "Strength #2", "Strength #3" (dropdowns of all 34 themes, alphabetical, labeled "Achiever (Executing)"), "Why? (one line)" (required on every vote), "Want to lead this? (optional)" (1–5), "Most likely to do (optional)" and "Least likely to do (optional)" (A–D).
  - Settings: only people in my organization, record name, multiple responses allowed (the latest counts), results never shared.
  - The intro states the privacy terms in story 34 and that results are not for performance review, hiring, promotion or pay.
  - The template link is an app setting. When it's missing, Mordecai shows the build steps.
- **Validation:** Mordecai checks the form through "Get form details" and "Get questions" and maps questions by title. A mismatch shows which question to fix.
- **Reading:**
  - While a window is open, Mordecai polls the next response number every few seconds, backing off on errors, and stops when the window closes.
  - The Excel fallback reads new rows by row order.
  - The SharePoint option reads items created since the window opened.
- **Window assignment:**
  - A response belongs to the window open at its submitted time, and the latest response per voter per window counts.
  - Responses outside every window are held for the manager.
  - A response with a theme picked twice is flagged and not counted.
  - Responses changed or sent after the reveal are excluded and flagged.
  - Voters outside the group count toward demand only. The manager's own vote is flagged and can be excluded. Panel votes go only to the reference.
- **Deletion:**
  - Deleting a session deletes its counted loadouts, totals row and shared-Bestiary row, plus its SharePoint items on the list option.
  - On the Forms path, Mordecai lists the response numbers to delete in Forms, because it can't delete Forms responses.
  - Deleting a room deletes all its sessions.
- **SharePoint option (guided):**
  1. On a SharePoint site they own, the manager creates a list named "Loadouts" with Strength1, Strength2 and Strength3 (Choice, required, with the 34 labelled strength options), Why (single line of text, required), WantToLead (number 1–5), and MostLikely and LeastLikely (Choice: A, B, C, D). Optional columns are TestNext (Choice: the four domains), Sure (number 1–5), MostUseful (Choice, the 34 options) and OneChange (single line of text).
  2. The manager turns on "Read items that were created by the user" and "Create items and edit items that were created by the user".
  3. The manager breaks inheritance so voters get Contribute, because Edit would let a voter change list settings.
  4. The manager confirms that only the user is an owner.
  Mordecai checks the column names and types it can read, and the Check list step requires separate confirmation of each setting it can't read.
- **Shared Bestiary list:**
  - A SharePoint list created once, outside the app, holding totals rows only.
  - Mordecai adds a row when the manager opts in, removes it when the session is deleted, and reads all rows for the combined Bestiary and the Consensus reference (same room key, 3 or more other Parties).
  - Raw votes never go to a shared list, because a site's owners can read every row.

### Session flow
- **Steps:** read (2 minutes) → vote 1 → round robin (why lines without names) → discussion (the manager is reminded to speak last) → vote 2 → reveal → close.
- **Clocks:**
  - Each step has a default clock the manager can extend or skip.
  - Single rooms: read 2 minutes; voting 1 minute per vote; round robin and discussion together about 10 minutes.
  - Raid moves: 10 minutes each (read 2, vote 1, round robin 3, discuss 2, vote 1, reveal 1).
- **Presenting mode:**
  - On automatically for a live session; a banner shows it.
  - Hides Matchup, names next to answers, want-to-lead ratings and per-person approach picks.
  - Matchup can't open while presenting. Turning Presenting off asks for confirmation.
- **Shared screen:** shows the scenario, the clock, the theme board (grouped by domain, rotated group order, alphabetical within each group, one-line descriptions), approach options A–D (shuffled per session, domains hidden), the vote link with a QR code, and the live count ("n of m loadouts locked in", where m is group members plus anyone else who voted).
- **The System** (with Dungeon extras on) announces the open, countdown, reveal, close, Contested, Scattered, the Raid reaction and gap cover hits. New announcer pools follow the established voice rules: no "ask" or "question", Microsoft, AI, office and remote-work banter, varied formats, long lines allowed, never a joke at an individual crawler's expense, plain wording when extras are off.

### Scoring (the Appendix, as decided)
All thresholds are defaults the manager can change.
- **Points:** #1 = 3, #2 = 2, #3 = 1, so each counted vote is worth 6. A theme's share is its points divided by total points. Room numbers come from vote 2.
- **Domain split:** points per domain as a percentage, rounded by largest remainder so it always totals 100. Tied remainders go by the app's domain order (Strategic Thinking, Executing, Relationship Building, Influencing).
- **Agreement:** Kendall's W on vote 2.
  - Each voter's unpicked themes share the mean of the remaining ranks (19 of 34), with the standard tie correction.
  - Labels: Strong at 0.5 or more, Mixed from 0.3 to 0.49, Scattered below 0.3, with a warning under 6 voters.
  - Calibration: random voting by 8 crawlers gives a median of about 0.12, and 0.18 at the 95th percentile.
- **Shift:** half the sum of the absolute differences in theme shares between vote 1 and vote 2.
- **Contested:** the top two themes are within 5% of the room's total points, or the top two approaches are within one vote (or tied).
- **Self-bias:** the share of #1 picks that are in the voter's own Top 5 (voters with a profile only). The bias-adjusted demand toggle counts picks in the voter's own Top 5 at half weight.
- **Room vs. reference:** R is the sum of squared differences between room and reference shares. The detail view lists themes by the largest squared difference first. Never applied to an individual.
- **Approach round:** the question reads "Which would you most likely do? Least likely?" The winning approach is the most "most likely" picks; the manager breaks ties, and the choice is logged.
- **Raid metrics:**
  - Adaptation is half the sum of absolute domain-share differences between action and counteraction.
  - Gap cover is the pressed domain's share in the counteraction minus its share in the action.
  - Mordecai suggests ending the Raid at +20 points or more. Turns are capped at 2, with at most three distinct reactions per move.
- **Bestiary:**
  - Demand by weighted points and by pick rate (the share of rooms where a theme was picked), with recency (sessions older than two quarters count half).
  - A Raid counts as one session; its action vote 2 is the room's demand, and its counteractions feed the Under pressure view.
  - A "vote" means one person's counted vote 2 in one session.
  - Confidence: Good at 4 or more sessions and 30 or more votes; Fair at 2–3 sessions or 15–29 votes; otherwise Too few to call.
- **Gap map:**
  - High demand: among the top 9 themes by weighted points (a quarter of 34, rounded up), or picked in at least 50% of rooms.
  - High supply: at least 25% of the group have it in their Top 5, with a minimum of 2 crawlers.
  - Zones: Covered (high demand, high supply), Critical gap (high demand, low supply), Untapped (low demand, high supply), Low priority (low, low).
  - Developed cover (crawlers who completed a Quest leading with the theme) is shown next to natural supply and never changes the zone.
  - The domain view applies the same rules by domain.
- **Matchup** (evidence only, never a score or a "can't"):
  - Lead candidates: want to lead 4–5 (when the question is on; when it's off, the self-nomination test is skipped), the room's top themes in their Top 5 or growth zone, their approach pick, and logged outcomes in that category.
  - Support: a Top 5 theme in a top room domain that the chosen Lead's Top 5 doesn't cover.
  - Stretch: a top-3 room theme ranked 6–17, plus want to lead 4–5, always paired with a guide.
  - Watch-out: the least-weighted domain, or the domain a Raid reaction pressed.
  - Minimums: at least 6 votes and agreement not Scattered.
  - Labels: "partial data" for crawlers with only a Top 5 report; the checklist on every Matchup; load risk when one crawler is Lead or Support in 3 or more room categories.
- **Development plan:** for each critical gap:
  - Guides: crawlers with the theme in their Top 5.
  - Learners: crawlers with it ranked 6–17, ordered by rank, then by want-to-lead in rooms that call for it. Crawlers with only a Top 5 report show "All 34 report needed".
  - Stretch picks become ready-made Quests paired with a guide Alliance.
  - A suggested Battle kit exercise.
- **Rerun due:** a room is due for a rerun one quarter after its last session.

### Room authoring checks
Mordecai runs these itself; findings are labeled "must fix" or "check".
- **Word counts:** "What's happening" is 60–120 words, and approach options are within 15 words of each other.
- **The room ends** on a "would" question.
- **Theme names:** whole-word matches. Common-word themes (Focus, Command, Input and so on) show as "check".
- **Real names:** names of crawlers and directory matches are "must fix". Customer names can't be detected, so the manager confirms the text is anonymized.
- **Domain cue words** (strategy, relationship, influence, execute and their forms) can't appear in only one option.
- **Pack pressure coverage:** whether the pack covers the eight pressures.
- **Gestalt review:** Gestalt's judgment review ("no right answer", "doesn't point to a strength") arrives as a room-review loot box.

### Gestalt and loot
- **Four new loot kinds,** each tied to a room key: room draft (structured template fields), reference draft (top 3 with reasons and a phase note), inject list (reaction sets per approach) and room review (pass or fail per judgment rule, with notes).
  - Payloads use the existing untrusted-input rules: text only, length caps, and names checked against the roster.
  - Rarity follows the existing rules, so a box about the whole Party is Legendary.
- **Claiming:**
  - A room draft opens the editor pre-filled.
  - A reference draft attaches as "Judgment (Gestalt draft, approved by you)" and is replaced by panel votes when they exist.
  - An inject list attaches unlocked, for the manager to edit and lock.
  - A review shows on the room.
- **The rulebook** gains a Boss Rooms section: terms, scoring, privacy, the four loot formats and the files Gestalt may read. It syncs automatically with the new version.

### Integration points
- **Party page:** a Bestiary summary (top demanded strengths and domains, critical gaps), collapsible and closed by default with a one-line summary.
- **This week:** new item kinds for a session waiting for reveal, a Matchup waiting for a decision, a room due for a rerun, and gap actions or Stretch Quests not started.
- **Lead this week:** gaps feed Model · Coach · Care moves; accepted Leads feed Model moves.
- **Character sheet:** "Called upon" (their strengths the Party picks most), where they could guide, and the room categories they've led. Never votes, want-to-lead or approach picks. Excluded from the crawler's emailed character sheet when it would reveal Matchup evidence.
- **Quests and Alliances:** pre-filled through the existing quest draft and alliance recording.
- **Connect prep:** guiding a development area counts as Assist or Combo impact. Matchup evidence never appears.
- **Guilds:** Boss Rooms follows the Guild being viewed.
- **Docs:** handbook and glossary terms (Boss Room, Loadout, Bestiary, Gap map, Matchup, Approach round, Reference, Raid, Red Cell, Presenting mode, Developed cover, Contested, Load risk), the features list and the data files list.
- **Versions:** release v1.5.0 "Boss Rooms", so What's new, the nav New tag and the rulebook sync follow.
- **Game layer:** achievements First Boss Room, Hive Mind (Strong agreement), Full Clear (a room run in every category of the pack), Called Shot (5 accepted Matchups logged as went well) and Counterpunch (a counteraction that covers the pressed domain). All of it turns off with Dungeon extras.
- **Progressive disclosure:** new secondary sections are collapsible, closed by default and summarized.

### Exports
- **Share:** a workbook with Summary, Demand, Gap map, Plan and Sessions (totals) sheets, and no names, answers or Matchups.
- **Private:** everything, marked "Confidential" in the file name and first row. Why text is included only when read live at export time.

### Wording
- The app UI uses Party, Guild and Crawler, Duel (1:1) and Battle (meeting), game word first with the original in parentheses. It never says "team", except for Microsoft Teams, folder names and verbatim Gallup quotes.
- Guidance in the app stays unsourced.
- Anything seen outside the app (the form, emails, exports) uses plain wording.
- Strengths language describes how people tend to work, never performance or potential.

### Build sequence
Each slice ends with generator checks, an end-to-end step, a visual check of every screen it touches, and the live exit test (run by the manager with real voters).
1. **Tracer:** Forms path setup; one Single room from a starter pack; vote 1 and vote 2 windows; live count; reveal of the top 3. Confirm whether Forms response numbers are sequential; if not, switch to the Excel workbook. Exit: 5 or more crawlers vote on phones in under a minute each, and the reveal matches the responses.
2. **Understand:** domain split, shift, agreement, Contested, self-bias, the Bestiary across sessions, the Share export. Exit: every value matches a hand calculation for one session.
3. **Reference:** panel window, Gestalt reference drafts, room vs. reference, authoring checks, room-review loot. Exit: a panel of 3 votes in advance, and the reveal lists the largest differences first.
4. **Decide:** gap map with developed cover, Matchup, development plan, Quests and Alliances, Outcome log, Private export. Exit: after 3 sessions, a manager names the gaps, the guides and a Lead candidate per category.
5. **Raid:** phases, locked injects, the Approach round and branching, contingency injects, merge, review, adaptation, gap cover, Under pressure. Exit: a 1-turn Raid in 40 minutes and 2 turns in 60, with metrics matching the export.
6. **Options and integration:** Excel fallback, the SharePoint option, the shared Bestiary and Consensus reference, the Party page, This week, Lead this week, Character sheet, Connect prep, achievements, announcer, docs, rulebook and What's new. Exit: a manager on the SharePoint option completes slices 1–4 with the same results.

## Testing Decisions

### What makes a good test
- Test external behavior at the highest seam: given inputs, assert outputs. Don't assert internal state, private helpers or structure.
- In the app, find things by accessible role and name, as a person or screen reader would.
- Use deterministic fixtures, and generated data across every report shape: Top 5 or All 34, any group size, any domain mix, any names (including Unicode). Never tailor tests to the reports currently loaded.
- Assert privacy by what leaves the manager's view: files written, exports, the totals payload, the Gestalt files, the shared list rows and the shared screen.

### Seams
There are three seams, all with prior art. Please confirm they match your expectations.
1. **The Boss Rooms engine (main seam).** One pure interface covers all scoring and decisions. It's tested by generator suites like the existing ones for synergies, loot, versions and the rulebook, which run millions of checks over generated profiles. The checks:
   - each counted vote is worth 6; domain splits total 100 with deterministic tie-breaks;
   - agreement is between 0 and 1, equals 1 for identical ballots, and stays below 0.3 at the median for random ballots of 8;
   - shift and adaptation lie between 0 and 1; Contested follows its threshold;
   - every theme lands in exactly one zone, and developed cover never changes a zone;
   - Matchup never produces a score or "can't"; Stretch always has a guide; load risk follows its rule;
   - window assignment: the latest counts, out-of-window responses are held, duplicate picks are flagged, changes after the reveal are excluded;
   - Raid branching handles ties and shared reactions;
   - the totals payload never contains names, addresses or why text.
2. **The connector boundary (existing end-to-end harness).** The Playwright suite mocks connectors by operation name, as it already does for OneDrive, Outlook, Office 365 Users and Copilot Studio. It adds:
   - Forms: "Get response details" with sequential numbers, gaps and an end; "Get form details" and "Get questions" for template validation.
   - Excel: list rows.
   - SharePoint: get, create and delete items, and list metadata.
   End-to-end steps cover:
   - setup and the session flow with 8 mock voters across windows;
   - Presenting mode hiding private panels, and Matchup only after the session;
   - reveal numbers, a Raid branch, the Bestiary and gap map;
   - one-click Quests and Alliances, and both exports (parse the Share workbook and assert no names);
   - the Gestalt totals file has no names, and the Character sheet never shows votes;
   - deletion, connector failure messages, plain wording with Dungeon extras off, keyboard, a 390 px mobile check, and no console errors.
3. **Copy checks (existing prose and voice suites).**
   - New strings never say "team" in the UI and never show undefined values.
   - New announcer pools pass the voice check: no "ask" or "question", office, AI and remote-work banter, varied formats.
   - The rulebook covers the new terms, files and loot kinds.

### Golden fixture: the worked example
The example in Proposal 3.1 is generated from this fixture, and the engine must reproduce every number.

- **Room text (66 words):** "A top customer's production system has been down for three hours, and their renewal is four months out. Their CIO has emailed your executive sponsor directly, and the support case has bounced between two engineering groups. The customer's project lead calls you every 30 minutes, and the next customer call starts in 30 minutes. You own the relationship. What would you do in the next hour?"
- **Vote 2 ballots (8 crawlers, #1, #2, #3):**
  1. Restorative, Communication, Command
  2. Restorative, Communication, Deliberative
  3. Restorative, Communication, Deliberative
  4. Restorative, Deliberative, Communication
  5. Command, Communication, Restorative
  6. Command, Communication, Strategic
  7. Empathy, Strategic, Restorative
  8. Empathy, Communication, Strategic
- **Vote 1:** the same, except crawler 1 (Restorative, Communication, Strategic) and crawler 5 (Empathy, Communication, Restorative).
- **Expected:**
  - Points: Restorative 14, Communication 13, Command 7, Empathy 6, Deliberative 4, Strategic 4 (48 in all). Vote 1 has Command 3, Empathy 9, Strategic 5.
  - Domain split: Influencing 42, Executing 38, Relationship Building 12, Strategic Thinking 8.
  - Shift: 8% (4 of 48). Agreement: W = 0.5648 (shown as 0.56), Strong.
  - Contested: Restorative and Communication (14 vs. 13).
  - Panel reference: Restorative 7, Communication 6, Deliberative 5 of 18 points, giving domain weights Executing 67, Influencing 33, Relationship Building 0, Strategic Thinking 0. Largest differences: Deliberative, then Command. R = 0.095.
  - Approach A wins with 4 of 8. Reaction set A presses Relationship Building (approach A neglects the customer).
  - Counteraction points: Relator 12, Communication 11, Empathy 9, Restorative 6, Command 5, Strategic 5, giving 44 / 33 / 13 / 10. Contested: Relator and Communication.
  - Adaptation 33%. Gap cover +31 points, so Mordecai suggests ending at turn 1.
  - Matchup: Dev's want-to-lead is 4.

## Out of Scope
- Voting through a Teams vote card posted by Gestalt (next release).
- Sessions and Raids voted before the meeting, and the Red Cell option (next release).
- Outcome references. They need 5 logged outcomes per category and a definition still to be designed (next release).
- A themed voting screen inside Mordecai (later).
- Mordecai creating sites or lists, changing list settings or setting permissions: blocked by policy, so setup is guided.
- Deleting Forms responses from Mordecai (no such action); Mordecai lists them for the manager.
- Calling Gestalt from inside the app; Gestalt help is asynchronous only.
- Dataverse, Teams and Loop polls, and shared spreadsheets as vote stores.
- Any use of Boss Rooms data for performance review, hiring, promotion or pay.
- Sharing individual answers, Matchups or why text with anyone but the crawler's own manager.

## Further Notes
- **Decision record:** Q1–Q21 (concept, naming, voting, store) and Q22–Q32 (platform-driven fixes) are all approved. Q22 is the Forms default; Q23 the totals-only roll-up; Q24 the privacy wording, two exports, Presenting mode, the manager vote and voters without a profile; Q25 the approach wording; Q26 the reactions; Q27 the Raid rules and clocks; Q28 developed cover; Q29 the on-screen board; Q30 the authoring checks; Q31 the data model and windows; Q32 Consensus and the Appendix additions.
- **To verify in Slice 1:** sequential Forms response numbers; whether "Get questions" (an internal operation) can be called from the app; template duplication links in this organization; the table name in a form's live workbook.
- **Slice 1 findings (build, 2026-10-27):**
  - The Microsoft Forms connector in this environment offers only "Get form details", "Get response details" and a webhook. "Get questions" isn't available to the app, so Mordecai learns which question is which from one test vote the manager sends during setup (Achiever, Activator, Adaptability; why "setup check"; want 1; most A; least B). The test vote never counts.
  - Responses are read by number. Setup records whether the numbers it walked were sequential. A number that's missing is read again before it's treated as a gap, because two crawlers can submit between reads. The live exit test with real voters is still to run.
  - Excel fallback: the manager names the workbook's path in their OneDrive; Mordecai uses its one table and the form's exact column titles. If the drive can't be worked out from the file, there's an Advanced field for the drive ID. Needs a live check.
  - The template duplicate link is an app setting any manager can paste; until it's set, the build steps (with a copy button for the 34 options) are shown.
- **Standing rules:**
  - Build for every profile and mass use; never tailor to the loaded reports.
  - Private manager data never goes into emails, PDFs, the handoff guide or Gestalt's roster.
  - Version numbers: a new MINOR version means new features.
- **Proposal 3.0's research sources** stay in the approver-facing document. The app shows no citations.
