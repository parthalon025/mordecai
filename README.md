# Mordecai

**A strengths-based leadership playbook for managers.** Mordecai reads each person's CliftonStrengths
report and Microsoft's leadership model, and turns them into help for the moments you lead in: who
should take a piece of work, how to give feedback that lands, where two people pull apart, and who
may need care this week.

It is told in the language of a dungeon crawl. The people you lead are your **Party**, each person is a
**Crawler**, and a one-on-one is a **Duel (1:1)**. In the app the game word comes first, and the plain
word follows in parentheses, so you never have to guess.

Mordecai is private to you, the Manager. Your Crawlers don't see it unless you choose to share
something with them.

![A Crawler's character sheet in Mordecai: their strengths wheel, their Class and their top five themes](docs/images/crawler.png)

## What you can do

| Page | What you get as a leader |
|---|---|
| **Party** | Where to spend your week. What needs you now (Duels, notes, Quest check-ins, people to recognize), who is ready for Connect season, where the Party is strong and where it has blind spots, and which pairs work best together. Share it all as a PDF. |
| **Crawlers** | How to lead each person as the individual they are: what they do best, how to lead, coach and recognize them, where they want to grow, and what to cover in your next Duel (1:1) and at Connect. Send them their own sheet in plain words, so you talk about it together. |
| **Tactics** | A plan for the moment in front of you, built from each person's strengths: who should take a piece of work, how to coach or give feedback so it lands, how to settle friction between two people, how to check a decision, roll out a change, notice who needs care and welcome someone new, and how to grow as a leader yourself. |
| **Encounters** | A shared language for how the Party works. In **Boss Rooms (scenario voting)** everyone votes privately on the strengths a common situation calls on, talks it through and votes again, so you learn what your work calls on, where the gaps are and who could lead, mentor or grow. The **Battle kit (meetings)** gives you ready-made meeting exercises with a facilitator and suggested pairs. |
| **Guilds** | A way to lead each group on its own terms: an account, a pod, a project, or each of your leads' groups from your org chart. Pick a Guild and every page focuses on it. |
| **Alliances** | People who make each other better: pairs whose strengths complement each other, an email to introduce them, and a log to check in on how it's going. |
| **Handoff guide** | A clean handover. A new manager or a partner learns how to lead your Party, from the people who agreed to share, never from your private notes. |
| **Player's handbook** | The reasoning behind every suggestion: how CliftonStrengths, Microsoft's leadership principles and the dungeon fit together, plus the glossary and version history. |

[Every feature, in pictures](docs/features.md) walks through each of these pages in detail.

The footer of every page shows the version and **What's new**. Pages with new features carry a **New**
tag for two weeks after an update.

## A look around

The pictures below show an invented Party, not real people. For every feature, each with a picture,
see [Every feature, in pictures](docs/features.md).

### Party: know where to spend your week

*This week* tells you what needs you, sorted into **Do now**, **This week** and **Keep growing**:
Duels (1:1s) to prepare for, notes to log, Quest check-ins, people to recognize and new suggestions
from Gestalt. Further down, see where the Party is strong, where it has blind spots and which pairs
bring out the best in each other.

![The Party page, with This week open: a Duel to prepare for tomorrow, Duels to log and people to recognize](docs/images/party.png)

### Crawlers: lead each person as they are

Each person's character sheet shows what they naturally do best: all 34 themes on the wheel, their
top ten lit up, and their signature themes beside it. The **Lead**, **Grow**, **Duel** and
**Connect** tabs turn that into how to lead and coach them, where they want to grow, what to talk
about in your next Duel (1:1) and how to prepare for Connect. The picture at the top of this page
is one.

### Tactics: give the work to the right person

Describe the work, or pick up to three things it needs, and see who would do it naturally, a partner
who covers the gaps, and someone it would stretch, with a kickoff brief and an email to offer it.
The other tabs help with the rest of leading: coaching, feedback, friction, decisions, change, care
checks, welcoming someone new and your own leadership.

![Tactics, Who should take this?, with three needs picked and three people suggested as natural fits](docs/images/tactics.png)

### Alliances: pair people who make each other better

See which pairs complement each other, what each person brings, where they may pull apart and which
of their themes balance each other. **Introduce** writes the email, and the **Alliance log** reminds
you to check in on the partnerships you form.

![Alliances: suggested pairs with what each person brings and the possible friction, beside the dominant domains map and the Alliance log](docs/images/alliances.png)

### Encounters: learn what your work calls on

After a few Boss Room Sessions, the **Bestiary** shows which strengths your Party's work calls on
most and how sure you can be of it, so you know which gaps to close and whom to grow. It shows
totals only, never who voted what.

![The Bestiary in Boss Rooms: points for each strength across four Sessions and the split by domain](docs/images/encounters.png)

### Guilds: lead each group on its own terms

Take Guilds from your org chart, or form your own for an account, a pod or a project. Open a Guild
and the whole app focuses on that group: its week, its strengths and its pairs.

![The Guilds page with one Guild of two Crawlers and its domain mix](docs/images/guilds.png)

### Player's handbook: see why it suggests what it does

The campaign loop shows how the pieces add up: know the Party, see how they lead, lead them, grow
them, play as a Party and count every kind of impact. Below it are the leadership model, the
glossary and the version history.

![The Player's handbook: the six steps of the campaign loop and how the rules stack](docs/images/handbook.png)

## What you need

- **Microsoft 365 for work or school.** Mordecai keeps its files in your OneDrive, reads names and your
  org chart from the directory, and reads upcoming Duels (1:1s) from your Outlook calendar.
- **CliftonStrengths reports** for the people you lead, Top 5 or All 34. A Gallup report PDF imports
  directly, or you can type the themes in.
- **For Boss Rooms:** a Microsoft Form you own, which collects the votes. Mordecai walks you through
  setting it up once. A SharePoint list or the form's Excel workbook also work.
- **Optional:** Gestalt, a companion agent in Microsoft 365 Copilot (see below).

## Getting started

To put your own copy into your organization's Microsoft 365:

- **Windows:** download [Get-Mordecai.cmd](https://github.com/parthalon025/mordecai/releases/download/installer/Get-Mordecai.cmd) and double-click it.
- **Mac:** paste this into Terminal and press Return:
  `/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/parthalon025/mordecai/main/scripts/install/get-mordecai.sh)"`

The installer asks its questions in pop-up windows. [INSTALL.md](INSTALL.md) has the details, other ways to install, and what your IT admin needs to turn on first.

1. **Open Mordecai.** It saves everything in a folder in your OneDrive called
   *Team Strengths Tracker*.
2. **Add your Crawlers.** On the Crawlers page, import each person's Gallup report PDF or type their
   themes. Names and emails come from the directory.
3. **Look at your Party.** The Party page fills in as Profiles arrive. **Level** shows how much of the
   Party has a Profile so far.
4. **Plan your week.** *This week* on the Party page lists upcoming Duels (1:1s), notes that are due
   and Quest check-ins.
5. **When you're ready, run a Boss Room** from Encounters. Set it up once, then run Sessions with the
   whole Party or one Guild.

## Your data and privacy

- **Everything stays in your OneDrive.** Mordecai keeps its files as plain JSON in your
  *Team Strengths Tracker* folder. Mordecai has no database of its own.
- **Private means only you.** Private items never appear on a shared screen, in a download, an
  email, the Handoff guide or Gestalt's files. That covers your Duel notes, readiness, paths and
  recognition.
- **Boss Room votes stay between each person and you.** Only totals leave your view: points for each
  strength, the domain split, agreement and shift. Never who voted what. **Presenting mode** keeps
  names and private details off the screen while you run a Session.
- **"Why" lines are yours to delete.** People can add a line about why they voted the way they did.
  Mordecai keeps those lines privately until you delete them, and the Private export leaves them out
  unless you choose to include them.
- **People can see their own record.** A Crawler may see their own Boss Rooms record and add a note,
  so you can look at it together in a Duel (1:1).
- **Gallup PDFs are read on your device** and never uploaded.
- **Copilot drafts are a round trip you control.** For Raids, Mordecai copies a packet for
  you to paste into Copilot, then checks what comes back before you import it.

## Gestalt, your companion agent

Gestalt is an optional companion agent in Microsoft 365 Copilot, built in Copilot Studio. It reads the
files in your folder and leaves **Loot boxes** (suggestions) for you to claim or toss. Nothing it
suggests takes effect until you claim it. **Ask Gestalt** in the top bar opens a chat with it, or a
link to it in Microsoft 365 Copilot when the app can't reach it directly.

Gestalt is never allowed to open your Boss Room Session details or your private notes. Mordecai
keeps a rulebook file in the folder that tells Gestalt what it may read and write, and rewrites it
whenever its features change.

## Words you'll see

| In Mordecai | Means |
|---|---|
| Party | Everyone you lead |
| Guild | A group inside the Party |
| Crawler | One person in the Party |
| Profile | A person's ranked CliftonStrengths themes |
| Class | The domain a person leads with |
| Duel (1:1) | A one-on-one with you |
| Battle (meeting) | A meeting of the Party |
| Quest | A growth goal a person leads with one of their top themes |
| Alliance | A partnership between two people whose strengths complement each other |
| Boss Room | A common work situation the Party votes on and talks through |
| Raid | A Boss Room played out as a decision tree, with the boss reacting to the Party's choices |
| Loot box | A suggestion from Gestalt |

The full glossary is in the app's **Player's handbook** and in [GLOSSARY.md](GLOSSARY.md).

## Help and feedback

Found something wrong, or have an idea? [Open an issue](../../issues/new/choose). Please describe
the problem without pasting anyone's real report, name or "why" text.

## For developers

How to build, test and change Mordecai is in [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Mordecai is licensed under the [Apache License 2.0](LICENSE).
