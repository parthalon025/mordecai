# Mordecai

A strengths-based leadership playbook for managers, built from each person's CliftonStrengths report and their company's leadership model, told in the language of a dungeon crawl. The game word comes first; the plain word follows in parentheses. Each entry's "Plain:" line gives that plain word (with an irregular plural in parentheses), and `src/lib/skins/plain-words.ts` matches it. _Avoid_ lists words to avoid as the term itself, not as its plain word.

"Mordecai" is the product's name in the Dungeon Skin, one field of the Skin (`product`), and the book's names (Mordecai, Crawler, The System, the Bronze to Legendary grades, safe room, Dungeon Crawler Carl) are the Dungeon Skin's words, kept in its folder (`src/lib/skins/dungeon/`) and nowhere else in `src/`. Business terms live in additional Skins: the Plain Skin names the product "Leader's Playbook" and shows no Dungeon word and no book name. Saved ids, file names and format ids keep "mordecai" and "crawler". Decision: `docs/adr/0011-company-models-and-skins-are-data.md`.

Every entry below is a Skin word (`tests/gen/skin.ts` checks each has a Dungeon word and a Plain word). Where Mordecai runs is not a Skin word, so its terms sit here:

**Microsoft 365 route**: Mordecai running inside Microsoft 365 as a Copilot Managed Runtime (CMR) app, reading the Manager's files, mail, calendar and directory through Microsoft's connectors. It is how Mordecai has always run. The Manager-facing name is **Mordecai for Microsoft 365** (the Skin's product name, then "for Microsoft 365"; the icon is always called Mordecai). Forms votes and Ask Gestalt work only on this route. _Avoid_: web app, cloud version, online mode.

**On this computer**: Mordecai running from a small program on the Manager's own computer, reading the same files, mail, calendar and directory through Microsoft Graph with the Manager's own sign-in instead of through the connectors (spec #94). The code calls it the On this computer route. Forms votes and Ask Gestalt stay on the **Microsoft 365 route**. Its failures carry a route code, which `src/lib/connector-error.ts` reads as one of the route's failure kinds, each with its own sentence. _Avoid_: local mode, desktop app, offline.

## People and groups

**Manager**:
The person using Mordecai to lead their Party. Mordecai is private to them.
Plain: manager
_Avoid_: User, admin, leader (when you mean the app's owner)

**Party**:
Everyone the Manager leads.
Plain: org
_Avoid_: Team, group, org (as the term)

**Guild**:
A named group inside the Party, either from the org chart or formed by the Manager for an account, pod or project.
Plain: group
_Avoid_: Sub-team, squad, pod (as the term itself)

**Crawler**:
A person in the Party.
Plain: person (people)
_Avoid_: Team member, teammate, employee, report, user

**Profile**:
A Crawler's ranked CliftonStrengths themes as recorded in Mordecai, either Top 5 or All 34.
Plain: profile
_Avoid_: Report (the Gallup document a Profile comes from), results

**Partial profile**:
A Profile with fewer than all 34 themes ranked.
Plain: partial profile
_Avoid_: Incomplete report

**Level**:
How much of the Party has a Profile.
Plain: profile coverage

## Strengths

**Theme**:
One of the 34 CliftonStrengths, such as Achiever or Woo.
Plain: theme
_Avoid_: Talent, skill, trait

**Domain**:
One of the four groups the 34 Themes fall into: Strategic Thinking, Executing, Relationship Building and Influencing.
Plain: domain

**Class**:
The Domain a Crawler leads with, shown as a game class.
Plain: lead domain
_Avoid_: Type, archetype

**Top 5**:
A Crawler's five highest-ranked Themes; where a Theme comes naturally to them.
Plain: Top 5
_Avoid_: Top 10 (as the meaning of "natural")

**Growth zone**:
A Theme ranked 6 to 17 for a Crawler: not natural yet, but within reach.
Plain: growth zone
_Avoid_: Weakness, development area (as a name for the ranks)

**Synergy**:
How two of one Crawler's Top 5 Themes work together.
Plain: theme pairing

**Alliance synergy**:
How one Theme from each of two Crawlers works together.
Plain: partner pairing
_Avoid_: Combo, crawler combo, party combo

**Buff, Debuff, Combo move**:
The three effects of a Synergy or Alliance synergy: what the pair does at its best, what to watch for, and how to bring it out. "Combo move" is one fixed phrase; it is not a Combo.
Plain: at its best, watch-out, how to bring it out

## Leadership

**Principle**:
One of the leadership principles of the Manager's company. At Microsoft: create clarity, generate energy and deliver success.
Plain: principle

**Proficiency**:
One of the leadership practices behind a **Principle**, as carried by a Crawler's Themes. At Microsoft: nine, three per Principle.
Plain: proficiency
_Avoid_: Practice (in the app), competency, skill

**Strongest principle**:
The Principle a Crawler's Proficiencies add up to most.
Plain: strongest principle

**Manager expectations**:
What the company expects a Manager to do each week; the frame for Lead this week. At Microsoft: Model · Coach · Care.
Plain: manager expectations
_Avoid_: Model · Coach · Care (as the term)

**Flex**:
How the Manager adjusts for one Crawler, given both of their Themes.
Plain: adjustment

**Readiness**:
How ready a Crawler is for their current goal; it sets the coaching stance. Private.
Plain: readiness

**Stage**:
Where the Party or a Guild is in forming, storming, norming or performing.
Plain: stage

**Co-op**:
How the Party works together in a Battle: Session zero, Spotlight, Stars and wishes.
Plain: working together

## Growth

**Quest**:
A growth goal a Crawler leads with one of their top Themes, with check-ins.
Plain: growth goal
_Avoid_: Development plan (except in emails, where plain words are used), goal, OKR

**Alliance**:
A partnership between two Crawlers whose strengths complement each other.
Plain: partnership
_Avoid_: Pairing, partnership (as the term), buddy

**Path**:
What a Crawler wants next: Specialist, Leader, Guide or Crossroads. Private.
Plain: career direction
_Avoid_: Career track, aspiration (as the name)

**Leader**:
The Path toward informal leadership without managing people.
Plain: informal leader
_Avoid_: Lead (as the Path's name)

**Guide**:
The Path toward managing people.
Plain: people manager
_Avoid_: Using Guide for anyone who coaches or mentors

**Campaign**:
A 90-day plan in three floors toward a Path, which can become a Quest.
Plain: 90-day plan

**Stretch**:
Work that calls on a Theme in a Crawler's Growth zone, always paired with someone for whom that Theme comes naturally.
Plain: stretch assignment
_Avoid_: Development assignment, reach

**Mentor**:
A Crawler who has a Theme in their Top 5 and helps another Crawler grow it.
Plain: mentor
_Avoid_: Guide, coach, buddy

**Learner**:
A Crawler growing a Theme in their Growth zone, with a Mentor.
Plain: learner

## Conversations and recognition

**Duel (1:1)**:
A one-on-one conversation between the Manager and a Crawler.
Plain: 1:1
_Avoid_: One-on-one, check-in (as the name)

**Battle (meeting)**:
A meeting of the Party or a Guild.
Plain: meeting
_Avoid_: Team meeting, sync

**Circles of impact**:
The company's ways of sorting impact, used for recognition and **Performance conversation** prep. At Microsoft: Solo (individual impact), Assist (contributing to others' success) and Combo (building on others' work); mentoring is always Assist. Those short names are the company file's game names; Plain names each circle by what it means.
Plain: circles of impact

**Combo**:
Only the third circle of impact: building on others' work.
Plain: building on others' work
_Avoid_: Using Combo for Alliance synergies

**Performance conversation**:
The company's periodic performance conversation; Mordecai only helps prepare for it. At Microsoft: Connect.
Plain: performance conversation
_Avoid_: Connect (as the term), review

**Performance season**:
The weeks before the Manager's next **Performance conversation**. At Microsoft: Connect season, six weeks.
Plain: performance season
_Avoid_: Connect season (as the term)

**Support referral**:
Where the Manager points a Crawler for free, confidential support for them and their family. At Microsoft: Microsoft CARES.
Plain: support referral
_Avoid_: CARES (as the term)

**Culture and values**:
The culture and values the company states, which the Manager's decision checks draw on. At Microsoft: One Microsoft and its values.
Plain: culture and values

**Adventure log**:
Everything that happened with one Crawler, newest first: Duels, recognition by circle, and Path, Readiness and Quest changes. Private.
Plain: activity log
_Avoid_: Campaign log, history

**Character sheet**:
A Crawler's own plain-language summary, safe to share with them.
Plain: strengths summary
_Avoid_: Profile page, report

## Gestalt and the game layer

**Gestalt**:
The Manager's optional companion agent, which an organization builds for itself (a copy ships with none). It reads Mordecai's files and leaves suggestions. Where the organization has named its own Gestalt and connected Copilot Studio, Ask Gestalt in the top bar can also try to chat with it; otherwise that button reads About Gestalt and says Gestalt isn't set up in the organization (docs/adr/0002).
Plain: Gestalt
_Avoid_: The bot, Copilot

**Loot box**:
A suggestion Gestalt leaves for the Manager to claim or toss.
Plain: Gestalt's suggestion
_Avoid_: Recommendation, suggestion card

**Rarity**:
How far a Loot box reaches: Bronze, Silver, Gold or Legendary. Set by Mordecai, never by Gestalt.
Plain: reach

**The System**:
The dungeon's announcer, heard only while Dungeon extras are on.
Plain: the announcer

**Dungeon extras**:
The switch for the game layer's flourishes: the System, achievements and quips.
Plain: fun extras

**Player's handbook**:
The in-app reference, from the footer: the leadership loop, how the rules stack, a glossary of every term and the version history.
Plain: handbook

**Private**:
Seen only by the Manager: never on a shared screen, in a download, an email, the handoff guide or Gestalt's files.
Plain: private

**Presenting mode**:
A state in which every Private section is hidden so the Manager can share their screen.
Plain: presenting mode

**Focus mode**:
When a section is opened or a card is selected to edit, the rest of the page fades (and blurs slightly on wider screens) so that one stands out. On by default; a top-bar switch turns it off. Off while presenting. Visual only.
Plain: focus mode

## Encounters

**Encounters**:
Exercises the whole Party (or a Guild) does together: Boss Rooms, Raids and the Battle kit.
Plain: group exercises
_Avoid_: Activities, workshops, games

## Boss Rooms

**Boss Room**:
A common work situation the Party reads, votes on and talks through.
Plain: work scenario
_Avoid_: Scenario, case, exercise (as the name)

**Starter pack**:
The set of Boss Rooms that comes with a role, such as Customer success or Engineering.
Plain: starter pack

**Session**:
One run of a Boss Room with the Party or a Guild.
Plain: session
_Avoid_: Game, round, meeting

**Loadout**:
One Crawler's vote in a Session: the three Themes the situation calls on most, in order.
Plain: top-3 vote
_Avoid_: Ballot, response, pick

**Vote 1, Vote 2**:
The private votes before and after the discussion; the room's result comes from Vote 2.
Plain: first vote, second vote

**Reveal**:
The moment the Party's Loadout is shown: #3, #2, #1, then the analysis.
Plain: reveal

**Agreement**:
How closely Loadouts match: Strong, Mixed or Scattered.
Plain: agreement

**Contested**:
A result where the top two Themes, or the top two approaches, are too close to call.
Plain: contested

**Approach round**:
Each Crawler picks the approach most and least like them (form questions "Most like me (optional)" and "Least like me (optional)").
Plain: approach vote
_Avoid_: Most likely, least likely

**Reference**:
A second view to compare the room with: Judgment (a panel or Gestalt's approved draft) or Consensus (other Parties). Never a correct answer.
Plain: reference

**Panel**:
Peer managers or strong performers who vote on a Boss Room in advance to form a Judgment Reference.
Plain: panel

**Raid**:
A Boss Room played as a wargame: action, the boss's reaction, the Party's counteraction, a merge and an after-action review. The example Raid, "Outage at a top account", is the app's own Raid that a Manager adds from the Raids tab in one click: it arrives as their own room, its tree locked once it passes the names check, and adding it again never makes a second copy (it brings an archived one back). Call it the example Raid, not a sample, demo or template (ADR 0019).
Plain: wargame

**Reaction**:
What the situation does in response to the approach the Party chose; it presses a Domain that approach neglected.
Plain: reaction

**Decision point**:
A diamond on the Raid tree where the Party votes: after the room (the Approach vote) and after each Reaction (the Counteraction vote). Each choice from it is a branch.
Plain: decision point

**Merge (shared sequel)**:
The closing card every branch of a Raid reaches, so different Parties can be compared at the same point.
Plain: shared sequel

**Tree picture**:
The Raid tree drawn left to right with lines you can drag from a card's dot; below about 900 px it stacks into nested branches you open and close. The "Goes to" pickers set the same lines.
Plain: tree diagram

**Normal, Heroic**:
The two versions of every Reaction, named like raid difficulty: Normal on a Raid's first run, Heroic on reruns.
Plain: standard, harder
_Avoid_: Most likely, most dangerous, deadly

**Where the Party moved under pressure**:
The Domain whose share rose most from action to counteraction. Never a grade, and Mordecai never suggests ending a Raid.
Plain: where the org moved under pressure
_Avoid_: Gap cover, gap covered

**Problem set**:
A group of Boss Rooms that share a work category and the pressures they carry, such as customer escalations under time pressure.
Plain: problem set
_Avoid_: Scenario type, bucket

**First read**:
A Crawler's Vote 1: what they notice when they think alone, before anyone speaks.
Plain: first take

**Vote 1 spread**:
Every First read shown at once before the round robin: Domain shares and the most picked Themes, counts only, no names.
Plain: first-vote spread

**Speaking order**:
The round robin's why lines in a random order, new on each move, so the first speakers don't always set the frame.
Plain: speaking order

**Paths not taken**:
The Reactions a Raid never met, walked one at a time in the after-action review with the options the Party would have had.
Plain: branches not taken

**Settled view**:
A Crawler's Vote 2: where they land after the discussion.
Plain: final take

**Reason tags**:
What a why line focuses on, such as the customer, people, process, risk, speed, the long term or evidence. Describes thinking; never a judgment.
Plain: reason tags

**Thinking map**:
How a Crawler, or the Party, thinks about each Problem set: first read, settled view, what they expect next, certainty, reasons and what they reach for under pressure. Never a score or a right answer.
Plain: thinking map
_Avoid_: Assessment, accuracy, performance

**Party read**:
The totals for one played Session in the `mordecai.partyread/1` format: domain splits, top Themes, agreement, option counts, reason-tag counts and history. Never names, Crawler IDs, single answers, why text or debrief free text; blind spots stay empty under 5 voters.
Plain: session totals
_Avoid_: Party report, results file

**Anchor room**:
The one Raid a Party reruns each quarter, so change stays visible while every other vignette adapts. While it is due, "Draft next vignette" stays off.
Plain: anchor scenario

**Next vignette**:
The next Raid drafted from a Party read through Copilot or Gestalt. It presses the Domain the Party read least, never the same Domain more than 2 vignettes in a row, and arrives as a draft or Loot box for the Manager's approval. In Duel prep, Mordecai picks a Crawler's next vignette from the library by a fixed rule; nothing goes to AI.
Plain: next scenario

**Bestiary**:
What the Party's work calls on, built from Sessions over time.
Plain: strengths demand
_Avoid_: Demand report, heat map

**Under pressure**:
What the Party reaches for in Raid counteractions.
Plain: under pressure

**Gap map**:
Each Theme placed as Covered, Critical gap, Untapped or Low priority, by demand against natural supply.
Plain: gap map

**Natural supply**:
How many Crawlers have a Theme in their Top 5.
Plain: natural supply

**Developed cover**:
Crawlers who completed a Quest leading with a Theme. Shown beside natural supply; never changes a zone.
Plain: developed cover

**Matchup**:
Private evidence for who could take the Lead, Support or Stretch role in a kind of work. Never a score.
Plain: role evidence
_Avoid_: Fit score, ranking, selection

**Lead (Matchup role)**:
The Crawler chosen to own a kind of work after a Session.
Plain: lead
_Avoid_: Owner, Leader (that's a Path)

**Support (Matchup role)**:
A Crawler whose Top 5 covers a Domain the Lead's doesn't.
Plain: support

**Growth plan**:
For each critical gap: its Mentors, its Learners and a Battle exercise.
Plain: growth plan
_Avoid_: Development plan

**Load risk**:
One Crawler is Lead or Support across three or more kinds of work.
Plain: overload risk

**Boss Rooms record**:
How one Crawler reads situations across Sessions: what they pick compared with the Party, whether discussion changes their mind, the approaches they lean toward and their wish to lead over time. Private; never a rating.
Plain: scenario record
_Avoid_: Voting history, profile, score

**Path fit**:
Evidence that a Lead or Stretch matches the Path a Crawler said they want. Never a requirement.
Plain: career fit

**Outcome log**:
The Manager's record of how each Matchup decision went.
Plain: outcome log
