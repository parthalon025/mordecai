import { useFun } from "@/lib/fun";
import { pickLine, type BossMoment } from "@/lib/boss-voice";
import type { Reveal } from "@/lib/boss-engine";
import type { Session, SessionStatus } from "@/lib/boss-types";
import { todayIso } from "@/lib/development";
import { labelWord } from "@/lib/skin";

/** The announcer's voice for sessions while the extras switch is on; quiet otherwise. */
export function useSystemVoice() {
  const say = (m: BossMoment, seed: string) => {
    const fun = useFun.getState();
    if (fun.enabled) fun.quip(pickLine(m, `${seed}|${todayIso()}`), labelWord("theSystem"));
  };
  return {
    step: (status: SessionStatus, s: Session) => {
      if (status === "read") say(s.currentMove.startsWith("counter") ? "reaction" : "open", s.id + s.currentMove);
      else if (status === "vote1" || status === "vote2") say("vote", s.id + status + s.currentMove);
      else if (status === "closed") say("close", s.id);
    },
    reveal: (rv: Reveal, s?: Session, moved = false) => {
      const seed = (s?.id ?? "") + rv.total;
      if (moved) say("moved", seed);
      else if (rv.agreement === "Scattered") say("scattered", seed);
      else if (rv.contested) say("contested", seed);
      else say("reveal", seed);
    },
    countdown: (seed: string) => say("countdown", seed),
  };
}
