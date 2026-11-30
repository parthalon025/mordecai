import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Building2, ClipboardCopy, Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState, LoadingState } from "@/components/states";
import { PageSection } from "@/components/page-section";
import { CompanyFileEditor } from "@/components/strengths/company-file-editor";
import { useCompany, useRecordCompanyLocation } from "@/hooks/use-company";
import type { CompanyLocation } from "@/lib/company-store";

// The company file gate: no screen renders until a company file has loaded (from SharePoint, or the
// last good copy). A Manager whose app has never loaded one sees the setup screen instead.

const POLICY_NOTE =
  "Your organization doesn't let apps create sites or set permissions, so your Company admin sets the location up by hand. Managers' apps only ever read the file; only the Company admin edits it.";

/** Guided steps for the Company admin (ADR 0005): Managers get read access only. */
const ADMIN_STEPS = [
  "On a SharePoint site you own, put the company file in a document library, for example /Shared Documents/company.json.",
  "Stop inheriting permissions on the file (or its folder) and give Managers Read, not Edit or Contribute, so they can open it but never change it.",
  "Keep yourself as the only owner, so only you can change the file.",
  "Send Managers the site's link and the file's path. Each Manager enters them here once.",
];

function CompanySetup({ location, missing, problems }: { location: CompanyLocation | null; missing: string; problems: string[] }) {
  const record = useRecordCompanyLocation();
  const [site, setSite] = useState(location?.site ?? "");
  const [path, setPath] = useState(location?.path ?? "");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setProblem("");
    setBusy(true);
    try {
      setProblem(await record(site, path));
    } catch {
      setProblem("Mordecai couldn't save the location to your OneDrive. Try again.");
    } finally {
      setBusy(false);
    }
  };
  const copySteps = () => {
    const text = `${ADMIN_STEPS.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n\n${POLICY_NOTE}`;
    void navigator.clipboard
      .writeText(text)
      .then(() => toast.success("Steps copied."))
      .catch(() => toast.error("Couldn't copy. Select the steps and copy them instead."));
  };
  return (
    <main className="mx-auto w-full max-w-2xl space-y-8 px-4 py-10">
      <div className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
          <Building2 aria-hidden="true" className="size-6 text-primary" />
          Set up your company file
        </h1>
        <p className="text-sm text-muted-foreground">
          Mordecai leads with your company's leadership model, read from one company file your Company admin keeps in SharePoint. Your app hasn't loaded it yet.
        </p>
      </div>
      <div role="alert" className="space-y-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
        <p className="flex items-start gap-2 font-medium">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-300" />
          {missing}
        </p>
        {problems.length > 0 && (
          <ul aria-label="Problems in the company file" className="list-disc space-y-1 pl-10">
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        )}
      </div>
      <PageSection title="Where your company file is" description="Your Company admin gives you these. Mordecai remembers them in your own OneDrive.">
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="company-site">Site link</Label>
            <Input id="company-site" value={site} onChange={(e) => setSite(e.target.value)} placeholder="https://contoso.sharepoint.com/sites/..." />
          </div>
          <div className="space-y-1">
            <Label htmlFor="company-path">File path</Label>
            <Input id="company-path" value={path} onChange={(e) => setPath(e.target.value)} placeholder="/Shared Documents/company.json" />
          </div>
          {problem && (
            <p role="alert" className="text-sm text-amber-300">
              {problem}
            </p>
          )}
          <Button type="submit" disabled={busy || !site.trim() || !path.trim()}>
            {busy && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
            Load company file
          </Button>
        </form>
      </PageSection>
      <PageSection
        title="For your Company admin"
        description={POLICY_NOTE}
        action={
          <Button type="button" variant="outline" size="sm" onClick={copySteps}>
            <ClipboardCopy aria-hidden="true" className="size-4" /> Copy the steps
          </Button>
        }
      >
        <ol aria-label="Steps for your Company admin" className="list-decimal space-y-2 pl-5 text-sm">
          {ADMIN_STEPS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <p className="text-sm">
          Are you the Company admin?{" "}
          <Link to="/company" className="font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
            Open the company file to edit it
          </Link>
          .
        </p>
      </PageSection>
      <Toaster theme="dark" />
    </main>
  );
}

/**
 * Renders the app once a company file has loaded; until then, loading, or the setup screen. The Company
 * admin's editor shows on its own before then, so a file with problems can be fixed from here.
 */
export function CompanyGate({ children }: { children: ReactNode }) {
  const company = useCompany();
  const { pathname } = useLocation();
  if (company.isPending)
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10">
        <LoadingState />
      </div>
    );
  if (company.isError)
    return (
      <ErrorState
        title="Mordecai couldn't open your OneDrive"
        description="Your company file's location and last good copy live there. Try again in a moment."
        action={
          <Button variant="outline" onClick={() => void company.refetch()}>
            Try again
          </Button>
        }
      />
    );
  if (company.data.status === "setup")
    return pathname === "/company" ? (
      <main className="flex-1">
        <CompanyFileEditor />
        <Toaster theme="dark" />
      </main>
    ) : (
      <CompanySetup {...company.data} />
    );
  return children;
}
