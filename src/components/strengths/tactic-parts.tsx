import type { ReactNode } from "react";
import { ClassTag } from "@/components/strengths/easter-eggs";
import { Link } from "react-router-dom";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Avatar } from "@/components/strengths/primitives";
import { EmailButton } from "@/components/strengths/share-actions";
import { useMe } from "@/hooks/use-directory";
import { sheetEmailHtml, type PrepSection } from "@/lib/email";
import { personHref, type Person } from "@/lib/roster";
import { depthLabel } from "@/lib/knowledge";
import { fill } from "@/lib/skin";

// Building blocks shared by the Tactics tools.

export function PersonPicker({
  id,
  label,
  people,
  value,
  onChange,
  exclude,
}: {
  id: string;
  label: string;
  people: Person[];
  value: string;
  onChange: (v: string) => void;
  exclude?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-60">
          <SelectValue placeholder={fill("Choose {crawler:a}")} />
        </SelectTrigger>
        <SelectContent>
          {people
            .filter((p) => p.name !== exclude)
            .map((p) => (
              <SelectItem key={p.name} value={p.name}>
                <span className="flex items-center gap-2">
                  {p.name}
                  <ClassTag domain={p.dominantDomains[0]} />
                </span>
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <h3 className="mb-1.5 font-mono text-xs font-semibold tracking-[0.2em] text-primary uppercase">{title}</h3>
      {children}
    </div>
  );
}

export function EmailMe({ label, heading, subtitle, sections }: { label: string; heading: string; subtitle: string; sections: PrepSection[] }) {
  const me = useMe();
  if (!me.data?.mail) return null;
  return (
    <EmailButton
      size="sm"
      label={label}
      draft={{
        title: label,
        description: "Goes to your own inbox",
        defaultTo: me.data.mail,
        defaultSubject: heading,
        defaultNote: "",
        buildHtml: (note) => sheetEmailHtml(heading, subtitle, sections, note),
      }}
    />
  );
}

export function PersonChip({ person, extra }: { person: Person; extra?: string }) {
  return (
    <Link
      to={personHref(person.name)}
      className="inline-flex items-center gap-2 rounded-full border py-0.5 pr-2.5 pl-0.5 text-sm hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Avatar name={person.name} size="sm" domain={person.dominantDomains[0]} />
      <span>{person.name}</span>
      <ClassTag domain={person.dominantDomains[0]} />
      {person.themes.length < 34 && (
        <span className="text-xs text-muted-foreground" title="How much of their CliftonStrengths ranking is on file">
          · {depthLabel(person)}
        </span>
      )}
      {extra && <span className="text-xs text-muted-foreground">{extra}</span>}
    </Link>
  );
}

