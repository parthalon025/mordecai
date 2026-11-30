// The System, hosting a Boss Room: the same smug dungeon host who finds office
// life hilarious. It needles the room, the boss and the workday, never a
// crawler. Shown only while Dungeon extras are on; plain wording otherwise.
// Lines pick by a seed (the session and the day), so a moment keeps its line.

export type BossMoment = "open" | "vote" | "countdown" | "reveal" | "close" | "contested" | "scattered" | "reaction" | "moved";

export const BOSS_LINES: Record<BossMoment, string[]> = {
  open: [
    "A Boss Room appears! Everybody mute your notifications and read in silence. Yes, even the person drafting a reply under the table.",
    "Welcome, crawlers, to a situation nobody scheduled. Read it twice. The boss certainly did.",
    "The door creaks open. Inside: a scenario, a ticking clock and absolutely no agenda. Read quietly, like it's an email from the CEO.",
    "New dungeon floor unlocked! The boss is waiting, the coffee is cold and the room is all yours. Silent read starts now.",
    "Attention, Party! Close the forty tabs. This one matters. Read the room before the room reads you.",
  ],
  vote: [
    "Voting is OPEN! Three strengths, in order, plus one line on why. No peeking at your neighbor's screen, this isn't a shared spreadsheet.",
    "Lock in your loadout! Number one, number two, number three. Choose like Copilot is watching. It isn't. Probably.",
    "The ballot box is live. Pick three, explain yourself in one line, and do it faster than a calendar invite gets declined.",
    "Phones out, crawlers! Scan the code, pick your three and hit submit before someone schedules a meeting about it.",
  ],
  countdown: [
    "Drumroll, please! Somebody unmute and provide a drumroll.",
    "Counting down from number three, because suspense is a renewable resource.",
    "The tally is in. The System has double-checked it, which is more than most status reports get.",
    "Hold onto your headsets. The Party's loadout, in reverse order, coming right up.",
  ],
  reveal: [
    "THE PARTY HAS SPOKEN! Somewhere, a slide deck just became slightly more accurate.",
    "There it is: the loadout this situation calls on. Frame it. Or at least pin it in the chat.",
    "Number one, revealed! The crowd goes mild. In this economy, mild is a standing ovation.",
    "Loadout confirmed. The boss looks nervous. The boss should be nervous.",
  ],
  close: [
    "Room cleared! Log it, learn it and go refill that coffee. You earned the refill, not the loot.",
    "Session closed. The sponsors are pleased. The sponsors are always pleased when nobody's camera froze.",
    "That's a wrap, crawlers. The Bestiary grows stronger. So does the backlog, but that's a different boss.",
  ],
  contested: [
    "CONTESTED! Two strengths, neck and neck, like two people saying 'go ahead' at the same time on a call.",
    "Too close to call! The top two are within a whisker. Talk it out, there's no tiebreaker in the employee handbook.",
    "A photo finish! This is a real tradeoff, not a typo. Debate responsibly.",
  ],
  scattered: [
    "Scattered! Everyone read a different room. That's on the room, not the Party. Rewrite it or run it again.",
    "The votes are all over the map, like a reply-all thread on a Friday. Maybe the room needs a clearer brief.",
  ],
  reaction: [
    "THE BOSS REACTS! An inject has entered the chat, and it did not wait to be admitted from the lobby.",
    "Plot twist incoming! The situation just pushed back. Adapt, crawlers. Adapt like it's a reorg.",
    "Uh oh. New information arrives, unannounced, like a meeting that should have been an email.",
  ],
  moved: [
    "The Party shifted under pressure! The System has noted the new direction and is pretending it saw it coming.",
    "Plans changed mid-fight. That's what fights are for. The boss is rereading its notes.",
  ],
};

export function pickLine(moment: BossMoment, seed: string): string {
  const pool = BOSS_LINES[moment];
  let h = 7;
  for (let i = 0; i < seed.length; i++) h = (Math.imul(h, 31) + seed.charCodeAt(i)) >>> 0;
  return pool[h % pool.length];
}
