// The program's settings: config.json in the data folder, each overridable by one environment variable
// (docs/specs/local-route.md, section 8). A value that fails validation is left at its default and named in
// `problems` by its key only: values are never logged or shown. There is no data-folder setting.

export type Cloud = "global" | "usgov" | "usgov-dod";
export const CLOUDS: readonly Cloud[] = ["global", "usgov", "usgov-dod"];

export interface Config {
  /** The Entra app registration's client id; none means "not set up". */
  clientId?: string;
  /** A tenant GUID, a domain name, or "organizations". */
  tenant: string;
  cloud: Cloud;
  /** 1024-65535; 0 (any free port) only through startProgram in tests. */
  port: number;
  /** Also request other people's job title, department and office (User.Read.All, admin consent). */
  fullProfiles: boolean;
  /** http(s)://host:port, user info allowed; never logged. */
  proxy?: string;
}

export const DEFAULT_PORT = 47821;
export const DEFAULTS: Config = { tenant: "organizations", cloud: "global", port: DEFAULT_PORT, fullProfiles: false };

type Key = keyof Config;
/** Each setting's config.json key and its environment override. */
export const ENV_OVERRIDES: Record<Key, string> = {
  clientId: "MORDECAI_CLIENT_ID",
  tenant: "MORDECAI_TENANT",
  cloud: "MORDECAI_CLOUD",
  port: "MORDECAI_PORT",
  fullProfiles: "MORDECAI_FULL_PROFILES",
  proxy: "HTTPS_PROXY",
};

/** Tenants that sign in personal accounts: Mordecai is for work accounts only, so "common" and "consumers" are refused by name, not by the shape of a domain. */
const PERSONAL_ACCOUNT_TENANTS = new Set(["common", "consumers"]);
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOMAIN = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

function proxyOk(v: string): boolean {
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return false;
  }
  return (u.protocol === "http:" || u.protocol === "https:") && !!u.hostname && !!u.port && u.pathname === "/" && !u.search && !u.hash && /^https?:\/\/[^/?#]+\/?$/i.test(v);
}

/** The value a setting takes from a raw file or environment value, or undefined when the value is invalid. */
const parse: { [K in Key]: (raw: unknown, fromEnv: boolean) => Config[K] | undefined } = {
  clientId: (raw) => (typeof raw === "string" && GUID.test(raw) ? raw.toLowerCase() : undefined),
  tenant: (raw) => {
    if (typeof raw !== "string") return undefined;
    const v = raw.toLowerCase();
    if (PERSONAL_ACCOUNT_TENANTS.has(v)) return undefined;
    if (v === "organizations" || GUID.test(v)) return v;
    return DOMAIN.test(v) ? v : undefined;
  },
  cloud: (raw) => (typeof raw === "string" && (CLOUDS as readonly string[]).includes(raw) ? (raw as Cloud) : undefined),
  port: (raw, fromEnv) => {
    const n = fromEnv ? (typeof raw === "string" && /^\d{1,5}$/.test(raw) ? Number(raw) : NaN) : raw;
    return typeof n === "number" && Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : undefined;
  },
  fullProfiles: (raw, fromEnv) => {
    if (fromEnv) return raw === "1" ? true : raw === "0" ? false : undefined;
    return typeof raw === "boolean" ? raw : undefined;
  },
  proxy: (raw) => (typeof raw === "string" && proxyOk(raw) ? raw : undefined),
};

/**
 * Reads config.json's text (null when there is no file) and the environment. An environment value wins over the
 * file's; an empty one counts as unset. Unknown keys in the file are ignored.
 */
export function readConfig(text: string | null, env: Record<string, string | undefined>): { config: Config; problems: string[] } {
  const problems: string[] = [];
  let file: Record<string, unknown> = {};
  if (text !== null) {
    try {
      const parsed: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) file = parsed as Record<string, unknown>;
      else problems.push("config.json");
    } catch {
      problems.push("config.json");
    }
  }
  const config: Config = { ...DEFAULTS };
  const set = <K extends Key>(key: K, value: Config[K]) => {
    config[key] = value;
  };
  for (const key of Object.keys(ENV_OVERRIDES) as Key[]) {
    const envValue = env[ENV_OVERRIDES[key]];
    const fromEnv = typeof envValue === "string" && envValue !== "";
    const raw = fromEnv ? envValue : Object.hasOwn(file, key) ? file[key] : undefined;
    if (raw === undefined || raw === null) continue;
    const value = parse[key](raw, fromEnv);
    if (value === undefined) problems.push(key);
    else set(key, value);
  }
  return { config, problems };
}

/** Each cloud's sign-in host (the one place besides msal-tokens.ts that names a login host: tests/lint/local-route.mjs). */
const SIGN_IN_HOSTS: Record<Cloud, string> = {
  global: "https://login.microsoftonline.com",
  usgov: "https://login.microsoftonline.us",
  "usgov-dod": "https://login.microsoftonline.us",
};

/**
 * The link an organization's IT opens to approve Mordecai once, built from the client id and the cloud's sign-in host,
 * or null when no client id is set. "organizations" is a sign-in audience, not a tenant the consent page knows, so it
 * becomes "common"; a tenant the Manager set is kept. Assumption: the consent page takes the tenant of the Manager's own
 * organization in that place (to be confirmed in the owner's first live check, spec section 21).
 */
export function approvalLink(config: Pick<Config, "clientId" | "tenant" | "cloud">): string | null {
  if (!config.clientId) return null;
  const tenant = config.tenant === "organizations" ? "common" : config.tenant;
  return `${SIGN_IN_HOSTS[config.cloud]}/${tenant}/adminconsent?client_id=${config.clientId}`;
}
