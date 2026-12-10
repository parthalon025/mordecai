import { useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Bot, ExternalLink, RotateCcw, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useAppStore } from "@/lib/store";
import { AGENT_NAME, agentErrorMessage, askAgent, isAgentUnreachable } from "@/lib/agent";
import { GESTALT_SET_UP, GESTALT_SETTINGS } from "@/lib/gestalt-settings";
import { AddProfileButton } from "@/components/strengths/profile-dialog";
import { Link } from "react-router-dom";
import { connectorErrorMessage, isConnectorPolicyBlock } from "@/lib/connector-error";
import { safeUrl } from "@/lib/safe-url";
import { firstName } from "@/lib/roster";
import { PLANS_KEY, ROSTER_KEY, useRoster } from "@/hooks/use-team-data";
import { cn } from "@/lib/utils";
import { LOOT_KEY } from "@/hooks/use-loot";
import { fill, productName } from "@/lib/skin";

/* ---------- Minimal, safe rendering of the agent's markdown ---------- */

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<strong key={`${keyBase}-b${i}`}>{m[1]}</strong>);
    else {
      const href = safeUrl(m[3]);
      out.push(
        href ? (
          <a key={`${keyBase}-a${i}`} href={href} target="_blank" rel="noreferrer noopener" className="underline underline-offset-2">
            {m[2]}
          </a>
        ) : (
          m[2]
        ),
      );
    }
    last = re.lastIndex;
    i += 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function AgentText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it, `li${blocks.length}-${i}`)}</li>);
    blocks.push(
      list.ordered ? (
        <ol key={`l${blocks.length}`} className="list-decimal space-y-1 pl-5">{items}</ol>
      ) : (
        <ul key={`l${blocks.length}`} className="list-disc space-y-1 pl-5">{items}</ul>
      ),
    );
    list = null;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const bullet = /^\s*[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || numbered) {
      const ordered = !!numbered;
      if (!list || list.ordered !== ordered) {
        flush();
        list = { ordered, items: [] };
      }
      list.items.push((bullet ?? numbered)![1]!);
      continue;
    }
    flush();
    if (!line.trim()) continue;
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    blocks.push(
      <p key={`p${blocks.length}`} className={cn(heading && "font-semibold")}>
        {inline(heading ? heading[1]! : line, `p${blocks.length}`)}
      </p>,
    );
  }
  flush();
  return <div className="space-y-2 break-words">{blocks}</div>;
}

/* ---------- Panel ---------- */

function useSuggestions(): string[] {
  const { pathname } = useLocation();
  const roster = useRoster();
  const match = /\/people\/([^/]+)$/.exec(pathname);
  let person: string | undefined;
  if (match) {
    try {
      person = decodeURIComponent(match[1]!);
    } catch {
      person = undefined;
    }
  }
  if (person && roster.data?.people.some((p) => p.name === person)) {
    const first = firstName(person);
    return [
      `How should I coach ${person} based on their strengths?`,
      `Who would be a strong partner for ${first}, and why?`,
      `What might get in ${first}'s way when their top themes are overused?`,
    ];
  }
  if (pathname.startsWith("/partnerships")) {
    return [fill("Suggest new strength pairings for the {party}"), "Show the pairing history", fill("Show the {party} roster")];
  }
  return [
    fill("Show the {party} roster"),
    fill("What are our {party}'s blind spots?"),
    fill("Suggest strength pairings for the {party}"),
    fill("How do I add {crawler:a}'s profile?"),
  ];
}

// Where Gestalt is published in Microsoft 365 Copilot: this organization's own link, or none (a copy ships with none).
const COPILOT_URL = safeUrl(GESTALT_SETTINGS.copilotUrl);

/** What an organization without its own Gestalt sees: no chat, and what still works. */
function NotSetUp() {
  const setOpen = useAppStore((s) => s.setAgentOpen);
  return (
    <section aria-labelledby="not-set-up-heading" className="space-y-3 rounded-xl border bg-card p-4">
      <h3 id="not-set-up-heading" className="text-sm font-semibold">
        {AGENT_NAME} isn't set up in your organization
      </h3>
      <p className="text-sm">
        {AGENT_NAME} is an optional companion agent in Microsoft 365 Copilot that an organization builds for itself. Yours hasn't connected one to {productName()}, so there is no chat here.
      </p>
      <p className="text-sm text-muted-foreground">
        {fill("Everything in {product} works on its own: add {crawler:many}, form {alliance:many}, plan {quest:many} and use Tactics.")}
      </p>
      <div className="flex flex-wrap gap-2">
        <AddProfileButton size="sm" label={fill("Add {crawler:a} here")} />
        <Button asChild size="sm" variant="outline" onClick={() => setOpen(false)}>
          <Link to="/partnerships">{fill("{Alliance:many} here")}</Link>
        </Button>
      </div>
    </section>
  );
}

export function AgentPanel() {
  const open = useAppStore((s) => s.agentOpen);
  const setOpen = useAppStore((s) => s.setAgentOpen);
  const draft = useAppStore((s) => s.agentDraft);
  const setDraft = useAppStore((s) => s.setAgentDraft);
  const messages = useAppStore((s) => s.messages);
  const conversationId = useAppStore((s) => s.conversationId);
  const addMessage = useAppStore((s) => s.addMessage);
  const setConversationId = useAppStore((s) => s.setConversationId);
  const resetConversation = useAppStore((s) => s.resetConversation);
  const unreachable = useAppStore((s) => s.agentUnreachable);
  const setUnreachable = useAppStore((s) => s.setAgentUnreachable);
  const setOpenState = useAppStore((s) => s.setAgentOpen);
  const qc = useQueryClient();
  const suggestions = useSuggestions();
  const endRef = useRef<HTMLDivElement>(null);

  const ask = useMutation({
    mutationFn: (message: string) => askAgent(message, conversationId),
    onSuccess: (reply) => {
      if (reply.conversationId) setConversationId(reply.conversationId);
      addMessage({
        role: "agent",
        text: reply.completed
          ? reply.text
          : `${reply.text ? `${reply.text}\n\n` : ""}${AGENT_NAME} is still working on this. Ask again in a moment for the result.`,
      });
      // The agent can add or remove profiles and record pairings; show its changes.
      void qc.invalidateQueries({ queryKey: ROSTER_KEY });
      void qc.invalidateQueries({ queryKey: PLANS_KEY });
      // Gestalt may have dropped loot boxes, too.
      void qc.invalidateQueries({ queryKey: LOOT_KEY });
    },
    onError: (err) => {
      // The panel shows the failure as a message; this is a diagnostic, not a crash.
      console.warn("agent request failed", err);
      if (isAgentUnreachable(err)) setUnreachable(true);
      addMessage({
        role: "agent",
        error: true,
        text: isConnectorPolicyBlock(err)
          ? connectorErrorMessage(err, "Copilot Studio")
          : agentErrorMessage(err),
      });
    },
  });

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, ask.isPending, open]);

  function send(text: string) {
    const message = text.trim();
    if (!message || ask.isPending) return;
    addMessage({ role: "user", text: message });
    setDraft("");
    ask.mutate(message);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    send(draft);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-4 py-3">
          <SheetTitle className="flex items-center gap-2">
            <span aria-hidden="true" className="flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Bot className="size-4" />
            </span>
            {AGENT_NAME}
          </SheetTitle>
          <SheetDescription>Companion agent</SheetDescription>
          {GESTALT_SET_UP && COPILOT_URL && (
            <a
              href={COPILOT_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Open in Microsoft 365 Copilot
              <ExternalLink aria-hidden="true" className="size-3.5" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite" aria-label="Conversation">
          {!GESTALT_SET_UP && <NotSetUp />}
          {GESTALT_SET_UP && unreachable && (
            <section aria-labelledby="handoff-heading" className="space-y-3 rounded-xl border bg-card p-4">
              <h3 id="handoff-heading" className="text-sm font-semibold">
                {COPILOT_URL ? `Use ${AGENT_NAME} in Microsoft 365 Copilot` : `${AGENT_NAME} can't be called from this app`}
              </h3>
              <p className="text-sm">
                Apps can't call agents built on the GitHub Copilot harness, or agents kept in another environment.{COPILOT_URL ? " Chat with it in Microsoft 365 Copilot; its roster changes show up here after Refresh." : ""}
              </p>
              <p className="text-sm text-muted-foreground">
                Don't have access to {AGENT_NAME}{fill("? You don't need it. Everything in {product} works on its own: add {crawler:many}, form {alliance:many}, plan {quest:many} and use Tactics.")}
              </p>
              <div className="flex flex-wrap gap-2">
                {COPILOT_URL && (
                  <Button asChild size="sm">
                    <a href={COPILOT_URL} target="_blank" rel="noreferrer noopener">
                      Open {AGENT_NAME}
                      <ExternalLink aria-hidden="true" className="size-3.5" />
                      <span className="sr-only">(opens in a new tab)</span>
                    </a>
                  </Button>
                )}
                <AddProfileButton size="sm" label={fill("Add {crawler:a} here")} />
                <Button asChild size="sm" variant="outline" onClick={() => setOpenState(false)}>
                  <Link to="/partnerships">{fill("{Alliance:many} here")}</Link>
                </Button>
              </div>
            </section>
          )}
          {GESTALT_SET_UP && messages.length === 0 && !unreachable && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Suggested questions</p>
              <ul className="space-y-2">
                {suggestions.map((s) => (
                  <li key={s}>
                    <button
                      type="button"
                      onClick={() => send(s)}
                      disabled={ask.isPending}
                      className="w-full rounded-lg border bg-card px-3 py-2 text-left text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
                    >
                      {s}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={cn("flex", m.role === "user" ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm",
                  m.role === "user"
                    ? "rounded-br-sm bg-primary text-primary-foreground"
                    : m.error
                      ? "rounded-bl-sm border border-destructive/40 bg-destructive/10 text-foreground"
                      : "rounded-bl-sm bg-muted font-mono text-[13px] text-foreground",
                )}
              >
                <span className="sr-only">{m.role === "user" ? "You:" : `${AGENT_NAME}:`} </span>
                {m.role === "agent" ? <AgentText text={m.text} /> : <p className="whitespace-pre-wrap break-words">{m.text}</p>}
              </div>
            </div>
          ))}
          {ask.isPending && (
            <div className="flex justify-start" role="status">
              <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-sm bg-muted px-3.5 py-3">
                <span className="sr-only">{AGENT_NAME} is thinking</span>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    className="size-1.5 animate-bounce rounded-full bg-foreground/60 motion-reduce:animate-none"
                    style={{ animationDelay: `${i * 150}ms` }}
                  />
                ))}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {GESTALT_SET_UP && !unreachable && (
        <form onSubmit={onSubmit} className="flex items-center gap-2 border-t px-4 py-3">
          {messages.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Start a new conversation"
              onClick={resetConversation}
              disabled={ask.isPending}
            >
              <RotateCcw aria-hidden="true" className="size-4" />
            </Button>
          )}
          <Input
            aria-label={`Message ${AGENT_NAME}`}
            placeholder={`Ask ${AGENT_NAME}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
          />
          <Button type="submit" size="icon" aria-label="Send message" disabled={!draft.trim() || ask.isPending}>
            <SendHorizontal aria-hidden="true" className="size-4" />
          </Button>
        </form>
        )}
        {GESTALT_SET_UP && unreachable && (
          <div className="border-t px-4 py-3">
            <Button variant="ghost" size="sm" onClick={() => setUnreachable(false)}>
              <RotateCcw aria-hidden="true" className="size-4" />
              Try the agent again
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
