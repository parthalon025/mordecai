import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, CircleAlert, Flag, Lock, Megaphone, Play, RefreshCw, Swords, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useConfirm } from "@/hooks/use-confirm";
import { useBossChanges, useBossSessions, useBossSettings, useSharedRows, useGroupContext, formsResponsesToDelete, useVoteReader, closeTime } from "@/hooks/use-boss";
import { useLive } from "@/lib/boss-live";
import { usePresenting } from "@/lib/presenting";
import { Private } from "@/components/strengths/private";
import { ApproachBoard, QrCode, StepClock, ThemeBoard, pct } from "@/components/boss/parts";
import { Countdown, RevealView } from "@/components/boss/reveal";
import { chooseApproach, extend, goTo, revealFor, openDebrief } from "@/lib/boss-session";
import { ManagerPick, MoveMoments, NotTakenWalk, PlayedPath, SpreadView, WalkPath } from "@/components/boss/raid-live";
import { PartyReadPanel } from "@/components/boss/party-read";
import { assignResponses, consensusReference, raidMetrics, reachLabel, totalsRow } from "@/lib/boss-engine";
import {
  REVIEW_FIELDS,
  branchesNotTaken,
  deleteSessionText,
  heldView,
  heldVoter,
  notTakenWalk,
  panelVotes,
  panelVotesText,
  scenarioRows,
  sessionFlow,
  speakingOrder,
  vote1Refs,
  vote1Spread,
  voteTally,
  type DebriefView,
  type SessionFlow,
  type VoteTally,
} from "@/lib/boss-session-view";
import type { Session, TotalsRow } from "@/lib/boss-types";
import { STICKY_TITLE } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { FORM_QUESTIONS } from "@/lib/boss-content";
import { useSystemVoice } from "@/components/boss/voice";
import { ClearFormDialog, SessionWhyPanel, showClearFormStep } from "@/components/boss/why-text";
import { safeCopy } from "@/lib/boss-why";
import { celebrateReveal } from "@/lib/boss-achievements";
import { labelWord, midWord, productName } from "@/lib/skin";

function useVoteLink(): string {
  return useBossSettings().source?.link ?? "";
}

function StepBar({ steps }: { steps: SessionFlow["steps"] }) {
  return (
    <ol aria-label="Session steps" className="flex flex-wrap gap-1.5 text-xs">
      {steps.map((st) => (
        <li
          key={st.id}
          aria-current={st.current ? "step" : undefined}
          className={cn("rounded-full border px-2.5 py-1", st.current ? "border-primary bg-primary/15 font-semibold" : st.done ? "text-muted-foreground line-through decoration-1" : "text-muted-foreground")}
        >
          {st.label}
        </li>
      ))}
    </ol>
  );
}

function Scenario({ s, big }: { s: Session; big: boolean }) {
  const r = s.room;
  return (
    <section aria-labelledby="scn" className="rounded-xl border bg-card p-4">
      <h2 id="scn" className="sr-only">
        The room
      </h2>
      <p className={cn("leading-relaxed", big ? "text-xl md:text-2xl" : "text-base")}>{r.happening}</p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
        {scenarioRows(r).map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}

function DebriefVote({ view, link, onOpen }: { view: DebriefView | null; link: string; onOpen: () => void }) {
  if (!view)
    return (
      <div className="space-y-1">
        <Button variant="outline" onClick={onOpen}>
          Open the debrief vote
        </Button>
        <p className="text-xs text-muted-foreground">A short vote: "{FORM_QUESTIONS.useful}" and "{FORM_QUESTIONS.change}". Under a minute.</p>
      </div>
    );
  return (
    <section aria-labelledby="debrief-vote" className="space-y-1 rounded-lg border border-primary/50 p-3">
      <h3 id="debrief-vote" className="font-semibold">
        {view.heading}
      </h3>
      <p className="text-sm">Answer "{FORM_QUESTIONS.useful}" and "{FORM_QUESTIONS.change}". The strength questions can stay empty.</p>
      {view.showLink && (
        <p className="text-sm break-all">
          <a href={link} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">
            {link}
          </a>
        </p>
      )}
      <p className="font-semibold tabular-nums" role="status" aria-live="polite">
        {view.status}
      </p>
    </section>
  );
}

function VotePanel({ link, tally, live }: { link: string; tally: VoteTally; live: { state: string; message: string } | undefined }) {
  return (
    <section aria-labelledby="vote-now" className="grid gap-4 rounded-xl border border-primary/50 bg-card p-4 md:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center gap-2">
        {link ? <QrCode text={link} label="QR code for the vote link" /> : null}
      </div>
      <div className="space-y-2">
        <h2 id="vote-now" className="text-lg font-bold">
          {tally.heading}
        </h2>
        <p className="text-sm">Pick the three strengths this situation calls on most, in order, and add one line on why. Your vote is private until the reveal.</p>
        {link && (
          <p className="text-sm break-all">
            <a href={link} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">
              {link}
            </a>
          </p>
        )}
        <p className="text-2xl font-black tabular-nums" role="status" aria-live="polite">
          {reachLabel(tally.count, tally.expected)}
        </p>
        {tally.duplicatesText && (
          <p className="flex items-center gap-1.5 text-sm text-amber-300" role="status">
            <CircleAlert aria-hidden="true" className="size-4" />
            {tally.duplicatesText}
          </p>
        )}
        {live?.state === "error" && (
          <p role="alert" className="text-sm text-amber-300">
            Votes couldn't be read from your vote source: {live.message} {productName()} keeps trying.
          </p>
        )}
      </div>
    </section>
  );
}

function SessionView({ s }: { s: Session }) {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const { boss, th } = useBossSettings();
  const changes = useBossChanges();
  const sessions = useBossSessions();
  const shared = useSharedRows();
  const group = useGroupContext(s.group.key, s.group.members);
  const presenting = usePresenting((x) => x.on);
  const setPresenting = usePresenting((x) => x.set);
  const live = useLive((x) => x.status[s.id]);
  const mem = useLive((x) => x.responses[s.id]);
  const link = useVoteLink();
  const voice = useSystemVoice();
  const [counted, setCounted] = useState(false);
  const [shown, setShown] = useState(0);
  const save = (next: Session) => changes.session.mutate(next);
  const { readNow, reveal } = useVoteReader(s, group, save);
  /** Moves to a step, closing any open vote window after every vote already read. */
  const step = (x: Session, status: Session["status"]) => goTo(x, status, undefined, closeTime(x.id));


  const responses = useMemo(() => Object.values(mem ?? {}), [mem]);
  const display = useMemo(
    () => assignResponses({ windows: s.windows, members: group.members, manager: group.manager, revealedAt: s.revealedAt, assign: s.overrides.assign, ignore: s.overrides.ignore }, responses.filter((r) => Number(r.ref) > s.startRef || r.source !== "forms")),
    [s, group.members, group.manager, responses],
  );
  const consensus = useMemo(() => (s.room.referenceType === "consensus" && shared.data ? consensusReference(shared.data, s.roomKey, boss.shared?.party ?? "") : null), [s, shared.data, boss.shared]);
  const rv = useMemo(() => revealFor(s, s.currentMove, { profileOf: group.profileOf, consensus, th }), [s, group.profileOf, consensus, th]);
  const actionRv = useMemo(() => (s.room.type === "raid" ? revealFor(s, "action", { profileOf: group.profileOf, th }) : null), [s, group.profileOf, th]);
  const tally = voteTally(s, display, group.members);
  const panel = panelVotes(s);
  const flow = sessionFlow(s, { sessions: sessions.data ?? [], approaches: rv.approaches, presenting, counted, link, members: group.members.length });
  const { panels: p, actions: a } = flow;
  const { isRaid, isCounter, reaction, options } = flow.raid;
  const metrics = p.underPressure && actionRv && reaction ? raidMetrics(actionRv.points, rv.points, reaction.presses) : null;

  // A live session turns Presenting mode on.
  useEffect(() => {
    if (flow.presentingOn) setPresenting(true, "session");
  }, [s.status, flow.presentingOn, setPresenting]);

  const go = (status: Session["status"]) => {
    const next = step(s, status);
    save(next);
    voice.step(status, s);
  };

  const doReveal = async () => {
    const re = await reveal();
    if (!re) return;
    save(re);
    setCounted(false);
    setShown(0);
    const r2 = revealFor(re, re.currentMove, { profileOf: group.profileOf, consensus, th });
    const rows: TotalsRow[] = [];
    const act = revealFor(re, isRaid ? "action" : "main", { th });
    if (act.votes) rows.push(totalsRow(re, re.totalsKey, act, "action"));
    for (const m of re.moves.filter((x) => x.type === "counter")) {
      const cr = revealFor(re, m.id, { th });
      if (cr.votes) rows.push(totalsRow(re, `${re.totalsKey}:${m.id}`, cr, "counter"));
    }
    if (rows.length) changes.totals.mutate({ key: re.totalsKey, rows, session: re });
    const hit = isCounter && reaction && actionRv ? raidMetrics(actionRv.points, r2.points, reaction.presses) : null;
    celebrateReveal(re, r2, sessions.data ?? [], hit);
    voice.reveal(r2, re, !!hit?.movedToward);
  };

  // A clear winner is recorded once revealed.
  useEffect(() => {
    if (flow.autoChoice) save(chooseApproach(s, flow.autoChoice, false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.status, s.loadouts.length]);

  const order = useMemo(() => speakingOrder(s, safeCopy("screen", s, { responses, refs: vote1Refs(s) })), [s, responses]);
  const spread = useMemo(() => vote1Spread(s), [s]);
  const nxt = flow.nextStep;

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className={cn("flex flex-wrap items-start justify-between gap-3", STICKY_TITLE)}>
        <div className="space-y-1">
          <p className="font-mono text-xs tracking-[0.2em] text-primary uppercase">
            {flow.kicker}
          </p>
          <h1 className="text-xl font-black">{s.room.title}</h1>
          <StepBar steps={flow.steps} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {flow.clock && (
            <StepClock key={s.stepAt} startedAt={s.stepAt} seconds={s.stepSeconds} label={flow.stepLabel} onExtend={() => save(extend(s))} onSkip={nxt ? () => (nxt === "revealed" ? void doReveal() : go(nxt)) : undefined} />
          )}
          <Button asChild variant="ghost" size="sm">
            <Link to="/encounters?tab=boss">
              <ArrowLeft aria-hidden="true" className="size-4" /> {labelWord("bossRoom", true)}
            </Link>
          </Button>
        </div>
      </div>

      {p.inject && (
        <section aria-labelledby="inject" className="rounded-xl border border-red-500/60 bg-red-500/10 p-4">
          <h2 id="inject" className="flex items-center gap-2 font-bold">
            <Megaphone aria-hidden="true" className="size-4" /> The situation reacts · {p.inject.source}
          </h2>
          <p className="mt-1 text-lg">{p.inject.inject}</p>
        </section>
      )}
      {p.injects.length > 0 && (
        <section aria-label="Injects" className="rounded-xl border border-amber-500/50 p-3 text-sm">
          {p.injects.map((t, i) => (
            <p key={i}>
              <span className="font-semibold">Update: </span>
              {t}
            </p>
          ))}
        </section>
      )}

      {p.draft && (
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Ready when you are</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {p.draft.checklist.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => go("read")} disabled={!p.draft.canStart}>
              <Play aria-hidden="true" className="size-4" /> Start: silent read
            </Button>
            {p.draft.judgment && (
              <Button variant="outline" onClick={() => save(goTo(s, "panel"))} disabled={!p.draft.canStart}>
                Open the panel vote
              </Button>
            )}
          </div>
          {p.draft.judgment && <p className="text-xs text-muted-foreground">{p.draft.panelNote}</p>}
        </section>
      )}

      {p.panelVote && (
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Panel vote is open</h2>
          <p className="text-sm">Send your panel the vote link below. Panel votes are kept for the reference only.</p>
          {link && (
            <p className="text-sm break-all">
              <a href={link} target="_blank" rel="noreferrer" className="font-medium text-primary underline underline-offset-2">
                {link}
              </a>
            </p>
          )}
          <p className="font-semibold" role="status" aria-live="polite">
            {panelVotesText(panel)} in
          </p>
          <Button onClick={() => save(step(s, "draft"))}>Close the panel vote</Button>
        </section>
      )}

      {p.merge && (
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">{labelWord("merge")}: everyone meets here</h2>
          <p className="text-lg">{p.merge.text}</p>
          <DebriefVote view={p.merge.debrief} link={link} onOpen={() => save(openDebrief(s))} />
          <Button onClick={() => go("review")}>
            After-action review <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        </section>
      )}

      {p.review && <ReviewPanel s={s} onSave={save} />}

      {p.scenario && <Scenario s={s} big={p.scenario.big} />}
      {p.vote && (
        <>
          <VotePanel link={link} tally={tally} live={live} />
          <Scenario s={s} big={false} />
          {p.approachBoard && (
            <section aria-labelledby="appr" className="rounded-xl border bg-card p-4">
              <h2 id="appr" className="mb-2 font-semibold">
                Which is most like you? Least like you?
              </h2>
              <ApproachBoard options={options} order={s.approachOrder} />
            </section>
          )}
          <section aria-labelledby="board" className="rounded-xl border bg-card p-4">
            <h2 id="board" className="mb-2 font-semibold">
              The 34 strengths
            </h2>
            <ThemeBoard order={s.domainOrder} />
          </section>
        </>
      )}
      {p.roundRobin && (
        <>
          <SpreadView spread={spread} />
          <section aria-labelledby="rr" className="rounded-xl border bg-card p-4">
            <h2 id="rr" className="font-semibold">
              Round robin: the why lines, no names
            </h2>
            <p className="text-sm text-muted-foreground">Each {midWord("crawler")} speaks once, starting from their own line. No debate yet. {order.note}</p>
            {order.quotes.length ? (
              <ol aria-label="Speaking order" className="mt-2 grid list-decimal gap-2 pl-6 md:grid-cols-2">
                {order.quotes.map((wl, i) => (
                  <li key={i} className="rounded-lg border p-3 text-base">
                    “{wl}”
                  </li>
                ))}
              </ol>
            ) : null}
            {order.tags.length ? (
              <>
                <p className="mt-2 text-sm text-muted-foreground">Why text deleted: reason tags only.</p>
                <ol className="mt-1 flex flex-wrap gap-2" aria-label="Reason tags for deleted why lines">
                  {order.tags.map((t, i) => (
                    <li key={i} className="rounded-full border px-2 py-0.5 text-sm">
                      {t.tags.join(", ")}
                    </li>
                  ))}
                </ol>
              </>
            ) : null}
            {!order.quotes.length && !order.tags.length && <p className="mt-2 text-sm">No why lines to show yet.</p>}
          </section>
        </>
      )}
      {p.discussion && (
        <section aria-labelledby="disc" className="rounded-xl border bg-card p-4 text-sm">
          <h2 id="disc" className="font-semibold">
            Discussion
          </h2>
          <p className="mt-1 flex items-center gap-1.5 font-medium text-primary">
            <Flag aria-hidden="true" className="size-4" /> Speak last, so your view doesn't anchor the {midWord("party")}.
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>What did you notice first, and what did you notice later?</li>
            <li>Which strength would matter most if the situation got worse?</li>
            <li>What would a less natural pick bring here?</li>
          </ul>
        </section>
      )}
      {p.reveal && (
        <>
          {p.reveal === "countdown" ? (
            <Countdown rv={rv} shown={shown} setShown={setShown} onDone={() => setCounted(true)} />
          ) : (
            <RevealView
              rv={rv}
              options={options}
              order={s.approachOrder}
              chosen={flow.chosen}
              presenting={presenting}
              approachRound={s.settings.approachRound}
              onChoose={flow.chooseInReveal ? (id, t) => save(chooseApproach(s, id, t)) : undefined}
            />
          )}
          {p.moveMoments && <MoveMoments debrief={p.moveMoments.debrief} next={p.moveMoments.next} />}
          {metrics && (
            <section aria-labelledby="raidm" className="rounded-xl border bg-card p-4 text-sm">
              <h2 id="raidm" className="font-semibold">
                Under pressure
              </h2>
              <p>
                {metrics.movedToward ? `${labelWord("movedUnderPressure")}: toward ${metrics.movedToward}` : `${labelWord("movedUnderPressure")}: no domain rose`} · Adaptation {pct(metrics.adaptation)}
              </p>
              <p className="text-xs text-muted-foreground">When to end the {midWord("raid")} is your call.</p>
            </section>
          )}
        </>
      )}

      {/* The manager's controls. */}
      {p.controls && (
        <section aria-label="Session controls" className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3">
          {a.advance && <Button onClick={() => go(a.advance!.to)}>{a.advance.label}</Button>}
          {a.reveal && <Button onClick={() => void doReveal()}>Close voting and reveal</Button>}
          {a.checkNow && (
            <Button variant="ghost" onClick={() => void readNow().then(() => toast.success("Checked for new votes."))}>
              <RefreshCw aria-hidden="true" className="size-4" /> Check now
            </Button>
          )}
          {/* At a tie, or with no "Most like me" answers, the Manager picks; the split is recorded, never shown. */}
          {a.managerPick && <ManagerPick line={a.managerPick.line} options={a.managerPick.options} order={s.approachOrder} value={flow.chosen} onPick={(id) => save(a.managerPick!.pick(id))} />}
          {a.releaseReaction && (
            <Button disabled={a.releaseReaction.disabled} onClick={() => save(a.releaseReaction!.next())}>
              <Swords aria-hidden="true" className="size-4" /> {a.releaseReaction.label}
            </Button>
          )}
          {a.playTurn2 && (
            <Button variant="outline" disabled={a.playTurn2.disabled} onClick={() => save(a.playTurn2!.next())}>
              {a.playTurn2.label}
            </Button>
          )}
          {a.merge && (
            <Button disabled={a.merge.disabled} onClick={() => save(a.merge!.next())}>
              {a.merge.label}
            </Button>
          )}
          {p.contingency && (
            <div className="flex flex-wrap items-center gap-1">
              <span className="text-xs text-muted-foreground">Contingency:</span>
              {a.contingency.map((c) => (
                <Button key={c.id} size="sm" variant="ghost" onClick={() => save(c.next())}>
                  {c.label}
                </Button>
              ))}
            </div>
          )}
          {a.closeSession && (
            <>
              <Button variant="outline" onClick={() => { save({ ...step(s, "closed"), revealedAt: s.revealedAt }); voice.step("closed", s); }}>
                Close the session
              </Button>
            </>
          )}
          {a.matchup && (
            <Private label={`${labelWord("matchup")} (private)`} compact>
              <Button asChild variant="outline">
                <Link to={`/boss/${s.id}/matchup`}>
                  <Users aria-hidden="true" className="size-4" /> {labelWord("matchup")}
                </Link>
              </Button>
            </Private>
          )}
          <span className="ml-auto" />
          {a.delete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                const nums = formsResponsesToDelete([s]);
                const desc = deleteSessionText(s, nums);
                if (!(await confirm({ title: "Delete this session?", description: desc, destructive: true, confirmLabel: "Delete session" }))) return;
                changes.removeSessions.mutate({ sessions: [s] });
                if (s.source !== "list" && nums.length) toast.message("Delete these in Forms", { description: `Response numbers: ${nums.join(", ")}`, duration: 20000 });
                showClearFormStep(`The Session and its why text are deleted from ${productName()}.${s.source !== "list" && nums.length ? ` Its Forms response numbers: ${nums.join(", ")}.` : ""}`);
                useLive.getState().forget(s.id);
                navigate("/encounters?tab=boss");
              }}
            >
              <Trash2 aria-hidden="true" className="size-4" /> Delete
            </Button>
          )}
        </section>
      )}

      {p.closed && (
        <section className="space-y-2 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">This session is closed</h2>
          <PlayedPath s={s} />
          <RevealView rv={actionRv ?? rv} options={s.room.approaches} order={s.approachOrder} chosen={s.chosen} presenting={presenting} approachRound={s.settings.approachRound} />
          <Button asChild variant="outline">
            <Link to={`/boss/${s.id}/matchup`}>
              <Users aria-hidden="true" className="size-4" /> {labelWord("matchup")}
            </Link>
          </Button>
        </section>
      )}
      {p.partyRead && <PartyReadPanel s={s} />}

      {p.walkPath && s.tree && <WalkPath tree={s.tree} rerun={flow.raid.rerun} />}

      <Private label="Who voted and held responses">
        <HeldResponses s={s} onSave={save} display={display} nameOf={group.nameOf} />
      </Private>
      <Private label="Why text and reason tags">
        <SessionWhyPanel s={s} />
      </Private>
      <ClearFormDialog />
    </div>
  );
}

function HeldResponses({ s, onSave, display, nameOf }: { s: Session; onSave: (s: Session) => void; display: ReturnType<typeof assignResponses>; nameOf: (v: string) => string | undefined }) {
  const v = heldView(s, display, nameOf);
  if (v.empty) return null;
  return (
    <section aria-labelledby="held" className="space-y-3 rounded-xl border bg-card p-4 text-sm" data-pdf-exclude>
      <h2 id="held" className="flex items-center gap-2 font-semibold">
        <Lock aria-hidden="true" className="size-4" /> Votes (private)
      </h2>
      {v.windows.map((w) => (
        <div key={w.id}>
          <p className="font-medium">{w.heading}</p>
          <p className="text-xs text-muted-foreground">{w.voters}</p>
        </div>
      ))}
      {s.held.length > 0 && (
        <div className="space-y-1">
          <p className="font-medium">{v.heldHeading}</p>
          <ul className="space-y-1">
            {s.held.map((h) => (
              <li key={h.ref} className="flex flex-wrap items-center gap-2">
                <span>
                  #{h.ref} · {heldVoter(h, nameOf)} · {new Date(h.submitted).toLocaleTimeString()}
                </span>
                {v.targets.map((w) => (
                  <Button key={w.id} size="sm" variant="outline" onClick={() => onSave({ ...s, overrides: { ...s.overrides, assign: { ...s.overrides.assign, [h.ref]: w.id } }, held: s.held.filter((x) => x.ref !== h.ref) })}>
                    {w.label}
                  </Button>
                ))}
                <Button size="sm" variant="ghost" onClick={() => onSave({ ...s, overrides: { ...s.overrides, ignore: [...s.overrides.ignore, h.ref] }, held: s.held.filter((x) => x.ref !== h.ref) })}>
                  Leave out
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {v.lateText && <p className="text-amber-300">{v.lateText}</p>}
    </section>
  );
}

function ReviewPanel({ s, onSave }: { s: Session; onSave: (s: Session) => void }) {
  const [r, setR] = useState(s.review);
  const notTaken = branchesNotTaken(s);
  const walkSteps = notTakenWalk(s);
  return (
    <section aria-labelledby="aar" className="space-y-3 rounded-xl border bg-card p-4">
      <h2 id="aar" className="font-semibold">
        After-action review
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        {REVIEW_FIELDS.map(([k, label]) => (
          <div key={k} className="space-y-1">
            <Label htmlFor={`aar-${k}`}>{label}</Label>
            <Textarea id={`aar-${k}`} rows={2} value={r[k]} onChange={(e) => setR({ ...r, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <PlayedPath s={s} />
      {walkSteps.length > 0 ? (
        <NotTakenWalk steps={walkSteps} />
      ) : (
        notTaken.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">{labelWord("pathsNotTaken")}</p>
            <ul className="list-disc pl-5">
              {notTaken.map((x) => (
                <li key={x.id}>{x.text}</li>
              ))}
            </ul>
          </div>
        )
      )}
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => onSave({ ...s, review: r })}>
          Save review
        </Button>
        <Button onClick={() => onSave({ ...goTo({ ...s, review: r }, "closed", undefined, closeTime(s.id)), revealedAt: s.revealedAt })}>Close the {midWord("raid")}</Button>
      </div>
    </section>
  );
}

export function BossSessionPage() {
  const { id } = useParams();
  const sessions = useBossSessions();
  const s = (sessions.data ?? []).find((x) => x.id === id);
  if (sessions.isPending) return <p className="p-6 text-sm text-muted-foreground">Loading the session…</p>;
  if (!s)
    return (
      <div className="space-y-2 p-6">
        <h1 className="text-xl font-bold">Session not found</h1>
        <p className="text-sm text-muted-foreground">It may have been deleted.</p>
        <Button asChild variant="outline">
          <Link to="/encounters?tab=boss">Back to {midWord("bossRoom", true)}</Link>
        </Button>
      </div>
    );
  return <SessionView s={s} />;
}

