// The program's settings (local/src/config.ts, docs/specs/local-route.md section 8): each setting's validation, the
// environment winning over config.json, problems named by key and never by value, and no data-folder setting.
import { approvalLink, DEFAULT_PORT, DEFAULTS, ENV_OVERRIDES, readConfig } from "../../local/src/config.ts";

let fails = 0, checks = 0;
const ok = (c: boolean, what: string) => { checks++; if (!c) { fails++; console.log("✗", what); } };
const file = (o: unknown) => JSON.stringify(o);
const ID = "11111111-2222-4333-8444-555555555555";

{
  const { config, problems } = readConfig(null, {});
  ok(JSON.stringify(config) === JSON.stringify(DEFAULTS) && problems.length === 0, "no file and no environment: the defaults");
  ok(config.port === DEFAULT_PORT && config.cloud === "global" && config.tenant === "organizations" && !config.fullProfiles && config.clientId === undefined, "defaults as section 8");
}

// Each setting: good values kept, bad ones left at the default and named by key.
const cases: [string, unknown, unknown][] = [
  ["clientId", ID.toUpperCase(), ID],
  ["clientId", "not-a-guid", undefined],
  ["tenant", "Contoso.example", "contoso.example"],
  ["tenant", ID, ID],
  ["tenant", "organizations", "organizations"],
  ["tenant", "common", undefined],
  ["tenant", "Common", undefined],
  ["tenant", "consumers", undefined],
  ["tenant", "CONSUMERS", undefined],
  ["tenant", "a b", undefined],
  ["cloud", "usgov", "usgov"],
  ["cloud", "usgov-dod", "usgov-dod"],
  ["cloud", "china", undefined],
  ["port", 50000, 50000],
  ["port", 80, undefined],
  ["port", 70000, undefined],
  ["port", "50000", undefined],
  ["port", 1024.5, undefined],
  ["fullProfiles", true, true],
  ["fullProfiles", "true", undefined],
  ["proxy", "http://proxy.contoso.example:8080", "http://proxy.contoso.example:8080"],
  ["proxy", "https://user:pw@proxy.contoso.example:8443/", "https://user:pw@proxy.contoso.example:8443/"],
  ["proxy", "socks5://proxy.contoso.example:1080", undefined],
  ["proxy", "http://proxy.contoso.example", undefined],
  ["proxy", "http://proxy.contoso.example:8080/path", undefined],
];
for (const [key, raw, want] of cases) {
  const { config, problems } = readConfig(file({ [key]: raw }), {});
  const got = (config as unknown as Record<string, unknown>)[key];
  const fallback = (DEFAULTS as unknown as Record<string, unknown>)[key];
  if (want === undefined) ok(got === fallback && problems.join() === key, `${key} ${JSON.stringify(raw)} is refused by key`);
  else ok(got === want && problems.length === 0, `${key} ${JSON.stringify(raw)} -> ${JSON.stringify(got)}`);
  ok(!problems.join(" ").includes(String(raw)) || String(raw) === key, `${key}: the problem never carries the value`);
}

// The environment wins; empty counts as unset; its text forms.
{
  const text = file({ port: 50000, cloud: "usgov", fullProfiles: false, tenant: "contoso.example" });
  const { config, problems } = readConfig(text, { MORDECAI_PORT: "50001", MORDECAI_CLOUD: "", MORDECAI_FULL_PROFILES: "1", MORDECAI_TENANT: ID });
  ok(config.port === 50001 && config.cloud === "usgov" && config.fullProfiles && config.tenant === ID && problems.length === 0, "an environment value wins; an empty one is unset");
  ok(readConfig(null, { MORDECAI_FULL_PROFILES: "0" }).config.fullProfiles === false, "MORDECAI_FULL_PROFILES=0");
  ok(readConfig(null, { MORDECAI_FULL_PROFILES: "yes" }).problems.join() === "fullProfiles", "MORDECAI_FULL_PROFILES=yes is refused");
  ok(readConfig(null, { MORDECAI_TENANT: "consumers" }).problems.join() === "tenant", "MORDECAI_TENANT=consumers is refused too");
  ok(readConfig(null, { MORDECAI_PORT: "5e4" }).problems.join() === "port", "MORDECAI_PORT must be digits");
  ok(readConfig(null, { HTTPS_PROXY: "http://proxy.contoso.example:8080" }).config.proxy === "http://proxy.contoso.example:8080", "HTTPS_PROXY sets the proxy");
  ok(Object.values(ENV_OVERRIDES).every((v) => v === "HTTPS_PROXY" || v.startsWith("MORDECAI_")), "every override is named");
}

// The file itself.
{
  ok(readConfig(`\uFEFF${file({ port: 50002 })}`, {}).config.port === 50002, "a byte-order mark is skipped");
  ok(readConfig("{oops", {}).problems.join() === "config.json", "unreadable JSON is named as the file");
  ok(readConfig("[1]", {}).problems.join() === "config.json", "a JSON array is named as the file");
  ok(readConfig(file({ surprise: 1, port: null }), {}).problems.length === 0, "unknown keys and nulls are ignored");
  const dataDir = readConfig(file({ dataDir: "C:/elsewhere" }), { MORDECAI_LOCAL_DATA_DIR: "C:/elsewhere" });
  ok(!JSON.stringify(dataDir.config).includes("elsewhere") && !Object.values(ENV_OVERRIDES).includes("MORDECAI_LOCAL_DATA_DIR"), "MORDECAI_LOCAL_DATA_DIR and a dataDir key have no effect");
}

// The approval link (spec section 8): built at run time from the client id and the cloud's sign-in host, for IT to open.
// A fixed dummy id: no real client id is ever in the repo.
{
  const base = { ...DEFAULTS, clientId: ID };
  ok(approvalLink(base) === `https://login.microsoftonline.com/common/adminconsent?client_id=${ID}`, 'global cloud, tenant "organizations": the global sign-in host, tenant "common" (organizations is no tenant of the consent page)');
  ok(approvalLink({ ...base, cloud: 'usgov' }) === `https://login.microsoftonline.us/common/adminconsent?client_id=${ID}`, 'US Government: its own sign-in host');
  ok(approvalLink({ ...base, cloud: 'usgov-dod' }) === `https://login.microsoftonline.us/common/adminconsent?client_id=${ID}`, 'US Government DoD: the same sign-in host');
  ok(approvalLink({ ...base, tenant: 'contoso.example' }) === `https://login.microsoftonline.com/contoso.example/adminconsent?client_id=${ID}`, 'a tenant the Manager set is kept');
  ok(approvalLink({ ...DEFAULTS }) === null, 'no client id, no link');
}

// The approval link (spec section 8): built at run time from the client id and the cloud's sign-in host, for IT to open.
// ID is a fixed dummy: no real client id is ever in the repo.
{
  const base = { ...DEFAULTS, clientId: ID };
  ok(approvalLink(base) === `https://login.microsoftonline.com/common/adminconsent?client_id=${ID}`, `global cloud, tenant "organizations": the global sign-in host and the consent page's "common"`);
  ok(approvalLink({ ...base, cloud: "usgov" }) === `https://login.microsoftonline.us/common/adminconsent?client_id=${ID}`, "US Government: its own sign-in host");
  ok(approvalLink({ ...base, cloud: "usgov-dod" }) === `https://login.microsoftonline.us/common/adminconsent?client_id=${ID}`, "US Government DoD: the same sign-in host");
  ok(approvalLink({ ...base, tenant: "contoso.example" }) === `https://login.microsoftonline.com/contoso.example/adminconsent?client_id=${ID}`, "a tenant the Manager set is kept");
  ok(approvalLink({ ...DEFAULTS }) === null, "no client id, no link");
}

console.log(`local-config: ${checks - fails}/${checks} checks passed`);
if (fails) process.exit(1);
