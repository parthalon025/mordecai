import { useQuery, useQueryClient } from "@tanstack/react-query";
import { loadCompany, recordCompanyLocation } from "@/lib/company-store";

export const COMPANY_KEY = ["company-file"] as const;

/** The company file, loaded once per app start (a change on SharePoint arrives on the next start). */
export function useCompany() {
  return useQuery({ queryKey: COMPANY_KEY, queryFn: loadCompany, staleTime: Infinity, refetchOnWindowFocus: false, retry: false });
}

/** Records the location from the setup screen, then loads from it. Resolves to "" or what's wrong. */
export function useRecordCompanyLocation() {
  const qc = useQueryClient();
  return async (site: string, path: string) => {
    const problem = await recordCompanyLocation(site, path);
    if (!problem) await qc.invalidateQueries({ queryKey: COMPANY_KEY });
    return problem;
  };
}
