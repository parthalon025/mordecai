// The Directory contract's base pass (spec #94): the cases in ./lib/directory-contract.ts, on the in-memory Directory Adapter and on
// the Microsoft 365 route's CMR Adapter (src/lib/directory-cmr.ts) over a scripted Office 365 Users record. They hold the directory
// rules #107 first checked: the org walk's 5 levels and its note, the 500-person cap, a person the directory doesn't know, and one
// person's reports limited to the cap the Adapter declares (200 under Microsoft 365, issue #88). What the connector is asked for,
// call by call, is the CMR pass's job (directory-calls).
import { createDirectory, type UsersCalls } from "@/lib/directory-cmr";
import { directoryContract, managerIn, memoryDirectory, type Org } from "./lib/directory-contract";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };

// The connector's shapes for an invented organization: a person's reports, at most `top` of them as the connector answers, a person
// it doesn't know with the directory's 404, a manager by whoever lists them, and nobody with a photo. A lookup naming a failing id
// answers the connector's 503.
const graphOf = (id: string) => ({ id, displayName: `Person ${id}`, givenName: `P${id}`, mail: `${id}@contoso.com` });
const NOT_FOUND = { success: false, error: { status: 404, message: "Resource not found" } };
const UNAVAILABLE = { success: false, error: { status: 503, message: "Service unavailable" } };
function scriptedUsers(org: Org, failing: readonly string[] = []): UsersCalls {
  const known = (id: string) => Object.hasOwn(org, id);
  const found = (id: string | undefined) => (id === undefined ? NOT_FOUND : { success: true, data: graphOf(id) });
  return {
    myProfile: async () => found(Object.keys(org)[0]),
    profile: async (id) => (failing.includes(id) ? UNAVAILABLE : found(known(id) ? id : undefined)),
    manager: async (id) => (failing.includes(id) ? UNAVAILABLE : found(managerIn(org, id))),
    directReports: async (id, _fields, top) => (failing.includes(id) ? UNAVAILABLE : known(id) ? { success: true, data: { value: org[id]!.slice(0, top).map(graphOf) } } : NOT_FOUND),
    search: async () => ({ success: true, data: { value: [] } }),
    photo: async () => NOT_FOUND,
  };
}

await directoryContract("in memory", memoryDirectory, { reportsCap: null }, ok);
await directoryContract("CMR over a scripted Office 365 Users record", (org, failing) => createDirectory(scriptedUsers(org, failing)), { reportsCap: 200 }, ok);

console.log(`directory: checks: ${checks}; failures: ${fails}`);
process.exit(fails ? 1 : 0);
