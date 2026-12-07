import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { chooseSkin, loadCompany, openCompanyFile, recordCompanyLocation, recordedCompanyLocation, saveCompanyFile, type CompanyLoad, type CompanyLocation } from "@/lib/company-store";

export const COMPANY_KEY = ["company-file"] as const;

/** The company file, loaded once per app start (a change on SharePoint arrives on the next start). */
export function useCompany() {
  return useQuery({ queryKey: COMPANY_KEY, queryFn: loadCompany, staleTime: Infinity, refetchOnWindowFocus: false, retry: false });
}

/** The Manager picks a Skin from the ones the company file offers: saved to their settings file, shown at once. */
export function useChooseSkin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const company = qc.getQueryData<CompanyLoad>(COMPANY_KEY);
      return company?.status === "ready" ? chooseSkin(company.file, id) : null;
    },
    onSuccess: (skin) => {
      if (skin) qc.setQueryData<CompanyLoad>(COMPANY_KEY, (c) => (c?.status === "ready" ? { ...c, skin } : c));
    },
  });
}

/** The company file's location as the settings file records it (null when none is), for the Company admin's editor. */
export function useRecordedCompanyLocation() {
  return useQuery({ queryKey: [...COMPANY_KEY, "location"], queryFn: recordedCompanyLocation, staleTime: Infinity, refetchOnWindowFocus: false, retry: false });
}

/** Records the location from the setup screen, then loads from it. Resolves to "" or what's wrong. */
export function useRecordCompanyLocation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ site, path }: { site: string; path: string }) => recordCompanyLocation(site, path),
    onSuccess: async (problem) => {
      if (!problem) await qc.invalidateQueries({ queryKey: COMPANY_KEY });
    },
  });
}

/** Opens the company file from a SharePoint location for the Company admin's editor. */
export function useOpenCompanyFile() {
  return useMutation({ mutationFn: (location: CompanyLocation) => openCompanyFile(location) });
}

/** Saves the Company admin's edit to a SharePoint location; once saved, this app loads the company file again, so it runs on the change. */
export function useSaveCompanyFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ location, file }: { location: CompanyLocation; file: unknown }) => saveCompanyFile(location, file),
    onSuccess: async (res) => {
      if (res.saved) await qc.invalidateQueries({ queryKey: COMPANY_KEY });
    },
  });
}
