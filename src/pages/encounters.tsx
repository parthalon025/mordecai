import { useSearchParams } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { Tabs, TabsContent, TabsTrigger } from "@/components/ui/tabs";
import { WrappingTabsList } from "@/components/strengths/wrapping-tabs";
import { WithRoster } from "@/components/strengths/with-roster";
import { BossRoomsTab } from "@/components/boss/hub";
import { MeetingTab } from "@/pages/tactics";
import { useScope } from "@/hooks/use-guilds";
import { ENCOUNTER_TABS, type EncounterTabId } from "@/lib/features";
import { STICKY_TITLE } from "@/lib/layout";
import { cn } from "@/lib/utils";
import { battleKitName } from "@/lib/boss-words";
import { glossed, isPlainWord, labelWord, midWord } from "@/lib/skin";
import type { Roster } from "@/lib/roster";

/** The tab names in the Skin's words, glossed where they are game words: "Boss Rooms (scenario voting)", "Battle kit (meetings)". */
const tabLabel = (id: EncounterTabId) => (id === "boss" ? glossed("bossRoom", labelWord("bossRoom", true), "scenario voting") : battleKitName());

function EncountersView({ roster }: { roster: Roster }) {
  const { guild } = useScope();
  const [params, setParams] = useSearchParams();
  const tabParam = params.get("tab");
  const tab: EncounterTabId = ENCOUNTER_TABS.some((t) => t.id === tabParam) ? (tabParam as EncounterTabId) : "boss";
  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div className={cn("flex flex-wrap items-center justify-between gap-3", STICKY_TITLE)}>
        <div>
          <h1 className="text-xl font-black tracking-[0.12em] uppercase">{labelWord("encounters")}</h1>
          <p className="text-sm text-muted-foreground">
            {guild ? `Exercises ${guild.name} does together.` : `Exercises the whole ${midWord("party")} does together${isPlainWord("party") ? "" : ` (${labelWord("party")} exercises)`}.`}
          </p>
        </div>
      </div>
      <Tabs
        value={tab}
        onValueChange={(v) =>
          setParams(
            (p) => {
              const next = new URLSearchParams(p);
              next.set("tab", v);
              return next;
            },
            { replace: true },
          )
        }
      >
        <WrappingTabsList>
          {ENCOUNTER_TABS.map((t) => (
            <TabsTrigger key={t.id} value={t.id}>
              {tabLabel(t.id)}
            </TabsTrigger>
          ))}
        </WrappingTabsList>
        <div className="mt-3 rounded-xl border bg-card p-4">
          <TabsContent value="boss">
            <BossRoomsTab />
          </TabsContent>
          <TabsContent value="meeting">
            <MeetingTab people={roster.people} />
          </TabsContent>
        </div>
      </Tabs>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <BookOpen aria-hidden="true" className="size-3.5" />
        Suggestions describe how people tend to work, not performance. Use them alongside what you know.
      </p>
    </div>
  );
}

export function EncountersPage() {
  return <WithRoster>{(roster) => <EncountersView roster={roster} />}</WithRoster>;
}
