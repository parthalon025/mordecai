import { isNotFound, readFile, writeText } from "@/lib/drive";
import { payloadText } from "@/lib/roster";
import { RULEBOOK_PATH, rulebookMarkdown, rulebookVersion, savedRulebookVersion } from "@/lib/rulebook";

// Keeps Gestalt's rulebook in the manager's OneDrive in step with this version
// of Mordecai. Runs quietly: a failure leaves the old copy and tries again the
// next time the app opens. The manual "Save to OneDrive" button still works.

export type RulebookSyncResult = "current" | "written" | "failed";

export async function syncRulebook(): Promise<RulebookSyncResult> {
  try {
    const want = rulebookVersion();
    const current = await readFile(RULEBOOK_PATH);
    if (current.success && savedRulebookVersion(payloadText(current.data)) === want) return "current";
    if (!current.success && !isNotFound(current.error)) return "failed";
    await writeText(RULEBOOK_PATH, rulebookMarkdown());
    return "written";
  } catch (err) {
    console.warn("rulebook sync skipped", err);
    return "failed";
  }
}
