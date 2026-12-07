import { useState } from "react";
import { Link } from "react-router-dom";
import { Combine, Sparkles, Swords, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { allSynergies, combosFor, partyCombos, sharedSynergy, type Combo, type Synergy } from "@/lib/synergy";
import { firstName, personHref, type Person } from "@/lib/roster";
import { Disclosure } from "@/components/strengths/disclosure";
import { fill, glossed, word } from "@/lib/skin";

// Synergy effects in the Skin's words: at their best, what to watch for, and how to use it.

function Effects({ best, watch, use }: { best: string; watch: string; use: string }) {
  return (
    <dl className="mt-1 space-y-1 text-sm">
      <div>
        <dt className="inline font-medium text-emerald-700 dark:text-emerald-400">
          <Sparkles aria-hidden="true" className="mr-1 inline size-3.5" />
          {glossed("buff", word("buff"), "at their best")}:{" "}
        </dt>
        <dd className="inline">{best}</dd>
      </div>
      <div>
        <dt className="inline font-medium text-amber-700 dark:text-amber-400">
          <TriangleAlert aria-hidden="true" className="mr-1 inline size-3.5" />
          {glossed("debuff", word("debuff"), "watch for")}:{" "}
        </dt>
        <dd className="inline text-muted-foreground">{watch}</dd>
      </div>
      <div>
        <dt className="inline font-medium text-primary">
          <Swords aria-hidden="true" className="mr-1 inline size-3.5" />
          {glossed("comboMove", word("comboMove"), "how to use it")}:{" "}
        </dt>
        <dd className="inline">{use}</dd>
      </div>
    </dl>
  );
}

function PairItem({ s }: { s: Synergy }) {
  return (
    <li className="rounded-lg border p-3">
      <p className="text-sm font-semibold">
        {s.a} <span className="text-muted-foreground">#{s.aRank}</span> + {s.b} <span className="text-muted-foreground">#{s.bRank}</span>
      </p>
      <Effects best={s.best} watch={s.watch} use={s.use} />
    </li>
  );
}

function ComboItem({ c, about }: { c: Combo; about: "person" | "pair" }) {
  const link = (name: string, text = name) => (
    <Link to={personHref(name)} className="text-primary underline-offset-4 hover:underline">
      {text}
    </Link>
  );
  return (
    <li className="rounded-lg border p-3">
      <p className="text-sm font-semibold">
        {about === "pair" ? (
          <>
            {link(c.person)} + {link(c.partner)}
          </>
        ) : (
          link(c.partner, `With ${c.partner}`)
        )}
        <span className="font-normal text-muted-foreground">
          {" "}
          · {c.theirs.theme} #{c.theirs.rank} + {c.partners.theme} #{c.partners.rank}
        </span>
      </p>
      <Effects best={c.best} watch={c.watch} use={c.use} />
    </li>
  );
}

/** A crawler's synergies: pairs among their top five, and combos with other crawlers. */
export function SynergiesCard({ person, party }: { person: Person; party: Person[] }) {
  const first = firstName(person.name);
  const all = allSynergies(person);
  const [showAll, setShowAll] = useState(false);
  const list = showAll ? all : all.slice(0, 3);
  const combos = combosFor(person, party, 3);
  return (
    <section aria-labelledby="synergy-heading" className="rounded-xl border bg-card p-4">
      <h2 id="synergy-heading" className="flex items-center gap-2 text-base font-semibold">
        <Combine aria-hidden="true" className="size-4 text-primary" />
        {word("synergy", { many: true })} <span className="font-normal text-muted-foreground">· how {first}'s top themes work together</span>
      </h2>
      {all.length === 0 ? (
        <p className="mt-2 text-sm">{fill("{Synergy:many} need at least two themes on file. Ask ")}{first} for their report.</p>
      ) : (
        <>
          <p className="mt-1 text-xs text-muted-foreground">
            {all.length === 1
              ? "Only two themes are on file, so there's one pair to read."
              : `${all.length} pairs among ${first}'s top ${Math.min(5, person.themes.filter((t) => t.rank <= 10).length)} themes, strongest first.`}
          </p>
          <ul className="mt-3 grid gap-3 md:grid-cols-3">
            {list.map((s) => (
              <PairItem key={`${s.a}+${s.b}`} s={s} />
            ))}
          </ul>
          {all.length > 3 && (
            <Button size="sm" variant="ghost" className="mt-2" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
              {showAll ? "Show the top 3" : `Show all ${all.length} pairs`}
            </Button>
          )}
        </>
      )}
      {combos.length > 0 && (
        // Other crawlers' strengths and watch-outs stay off this crawler's PDF.
        <Disclosure
          id="combos"
          headingLevel={3}
          className="mt-4 rounded-none border-0 border-t bg-transparent p-0 pt-3"
          title={word("allianceSynergy", { many: true })}
          summary={`Best with ${combos.map((c) => firstName(c.partner)).join(", ")}.`}
        >
          <p className="text-xs text-muted-foreground">Whose strengths combine best with {first}'s, one top theme each.</p>
          <ul className="mt-2 grid gap-3 md:grid-cols-3">
            {combos.map((c) => (
              <ComboItem key={c.partner} c={c} about="person" />
            ))}
          </ul>
        </Disclosure>
      )}
    </section>
  );
}

/** The party's strongest combos, and the synergy most crawlers share. */
export function PartyCombosCard({ people }: { people: Person[] }) {
  const combos = partyCombos(people, 3);
  const shared = sharedSynergy(people);
  if (!combos.length && !shared) return null;
  return (
    <section aria-labelledby="party-combos-heading" className="rounded-xl border bg-card p-4">
      <h2 id="party-combos-heading" className="flex items-center gap-2 text-base font-semibold">
        <Swords aria-hidden="true" className="size-4 text-primary" />
        {fill("{Party} {allianceSynergy:many}")} <span className="font-normal text-muted-foreground">{fill("· where {crawler:many,own} strengths combine best")}</span>
      </h2>
      {combos.length > 0 && (
        <ul className="mt-3 grid gap-3 md:grid-cols-3">
          {combos.map((c) => (
            <ComboItem key={`${c.person}+${c.partner}`} c={c} about="pair" />
          ))}
        </ul>
      )}
      {shared && (
        <p className="mt-3 text-sm">
          <span className="font-semibold">{fill("Shared {synergy}: ")}</span>
          {shared.a} + {shared.b} is the strongest pair for {shared.names.length} {fill("{crawler:many}")} ({shared.names.map(firstName).join(", ")}).{" "}
          {fill("Expect it to shape how the {party} works, and watch for its {debuff} showing up together.")}
        </p>
      )}
    </section>
  );
}
