// What Windows' reg.exe and macOS's /usr/sbin/scutil --proxy print for the computer's proxy, one copy for every reader: the gate's
// fixtures for the setup Module's proxy reader (tests/lint/installer-network.mjs), the installer harnesses' settings files (run.ps1 and
// mac-harness.mjs write them for MORDECAI_PROXY_SETTINGS) and their self-tests (selftest.ps1, mac-selftest.mjs). Each Windows sample is
// the text of the two queries the reader makes (the current user's internet settings key, then the policy value ProxySettingsPerUser);
// each Mac sample is scutil's dictionary. Each comes with what the reader must answer. Every host is made up or 127.0.0.1.
//   node tests/installer/proxy-samples.mjs write <folder> [<port>] [<stand-in port>]   writes each sample to <folder>/<name>.txt,
//     {port} and {standin} filled in
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const USER_KEY = "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";
const POLICY_KEY = "HKEY_LOCAL_MACHINE\\SOFTWARE\\Policies\\Microsoft\\Windows\\CurrentVersion\\Internet Settings";

/**
 * reg.exe's output for the user's key holding `values` ({ name: value }: a number is a REG_DWORD, text a REG_SZ), then, when
 * `perUser` is a number, the policy key with ProxySettingsPerUser. As reg.exe prints it: a blank line, the key, each value
 * indented four spaces, its type and its data four spaces apart, a blank line.
 */
export function regText(values = {}, perUser = null) {
  const line = (name, value) => `    ${name}    ${typeof value === "number" ? `REG_DWORD    0x${value.toString(16)}` : `REG_SZ    ${value}`}`;
  const user = ["", USER_KEY, line("DisableCachingOfSSLPages", 0), ...Object.entries(values).map(([n, v]) => line(n, v)), ""];
  const policy = perUser === null ? [] : ["", POLICY_KEY, line("ProxySettingsPerUser", perUser), ""];
  return `${[...user, ...policy].join("\r\n")}\r\n`;
}

const none = { kind: "none", address: "", leaveOut: [] };
const proxy = (address, leaveOut = []) => ({ kind: "proxy", address, leaveOut });
const script = { kind: "script", address: "", leaveOut: [] };
const PAC = "http://wpad.fabrikam.example/proxy.pac";

/** The Windows samples: { name: { text, want } }. `want` is the reader's answer ({ kind, address, leaveOut }). */
export const WINDOWS_PROXY_SAMPLES = {
  manual: { text: regText({ ProxyEnable: 1, ProxyServer: "proxy.fabrikam.example:8080" }), want: proxy("http://proxy.fabrikam.example:8080") },
  "with-scheme": { text: regText({ ProxyEnable: 1, ProxyServer: "http://proxy.fabrikam.example:3128" }), want: proxy("http://proxy.fabrikam.example:3128") },
  "per-scheme": { text: regText({ ProxyEnable: 1, ProxyServer: "http=web.fabrikam.example:80;https=secure.fabrikam.example:8443;socks=socks.fabrikam.example:1080" }), want: proxy("http://secure.fabrikam.example:8443") },
  "http-only": { text: regText({ ProxyEnable: 1, ProxyServer: "http=web.fabrikam.example:80" }), want: none },
  "socks-only": { text: regText({ ProxyEnable: 1, ProxyServer: "socks=socks.fabrikam.example:1080" }), want: none },
  disabled: { text: regText({ ProxyEnable: 0, ProxyServer: "proxy.fabrikam.example:8080" }), want: none },
  script: { text: regText({ ProxyEnable: 0, AutoConfigURL: PAC }), want: script },
  "script-and-manual": { text: regText({ ProxyEnable: 1, ProxyServer: "proxy.fabrikam.example:8080", AutoConfigURL: PAC }), want: proxy("http://proxy.fabrikam.example:8080") },
  "policy-machine": { text: regText({ ProxyEnable: 1, ProxyServer: "proxy.fabrikam.example:8080" }, 0), want: none },
  "policy-per-user": { text: regText({ ProxyEnable: 1, ProxyServer: "proxy.fabrikam.example:8080" }, 1), want: proxy("http://proxy.fabrikam.example:8080") },
  "leave-out": {
    text: regText({ ProxyEnable: 1, ProxyServer: "proxy.fabrikam.example:8080", ProxyOverride: "<local>;*.corp.fabrikam.example;10.*;intranet;192.168.40.7" }),
    want: proxy("http://proxy.fabrikam.example:8080", [".corp.fabrikam.example", "intranet", "192.168.40.7"]),
  },
  ampersand: { text: regText({ ProxyEnable: 1, ProxyServer: "proxy&fabrikam.example:8080" }), want: none },
  caret: { text: regText({ ProxyEnable: 1, ProxyServer: "proxy^fabrikam.example:8080" }), want: none },
  percent: { text: regText({ ProxyEnable: 1, ProxyServer: "proxy%fabrikam.example:8080" }), want: none },
  bang: { text: regText({ ProxyEnable: 1, ProxyServer: "proxy!fabrikam.example:8080" }), want: none },
  quote: { text: regText({ ProxyEnable: 1, ProxyServer: 'proxy"fabrikam.example:8080' }), want: none },
  space: { text: regText({ ProxyEnable: 1, ProxyServer: "proxy fabrikam.example:8080" }), want: none },
  underscore: { text: regText({ ProxyEnable: 1, ProxyServer: "proxy_fabrikam.example:8080" }), want: none },
  ipv6: { text: regText({ ProxyEnable: 1, ProxyServer: "[fd00::8]:8080" }), want: none },
  "user-name": { text: regText({ ProxyEnable: 1, ProxyServer: "ana@proxy.fabrikam.example:8080" }), want: none },
  "no-port": { text: regText({ ProxyEnable: 1, ProxyServer: "proxy.fabrikam.example" }), want: none },
  empty: { text: "", want: none },
  // The injection set: values cmd or bash would run, expand or cut. The reader answers none and prints nothing else.
  "inject-command": { text: regText({ ProxyEnable: 1, ProxyServer: "p&echo CANARY@proxy.example:8080" }), want: none, injection: true },
  "inject-percent": { text: regText({ ProxyEnable: 1, ProxyServer: "%PATH%:8080" }), want: none, injection: true },
  "inject-bang": { text: regText({ ProxyEnable: 1, ProxyServer: "!x!:8080" }), want: none, injection: true },
  "inject-caret": { text: regText({ ProxyEnable: 1, ProxyServer: "a^b:8080" }), want: none, injection: true },
  "inject-quote": { text: regText({ ProxyEnable: 1, ProxyServer: 'a"b:8080' }), want: none, injection: true },
};

/**
 * The harness's settings files, each written at run time with the port it names ({port}: a closed port the harness holds, or the
 * stand-in's): every scheme names 127.0.0.1. `none` is every phase's default; `manual` a proxy set in Windows' internet settings;
 * `manual-source` the same with a made-up company package source left out of the proxy; `script` a proxy script. The getter's
 * (#380) name the stand-in Git host's port ({standin}), so its retry through the computer's proxy reaches the stand-in: `stand-in`
 * a plain address, `stand-in-scheme` a per-scheme list naming it for every scheme, `stand-in-http-only` a list with only http=
 * (Windows sends secure connections direct then, so the reader answers none).
 */
export const HARNESS_PROXY_SETTINGS = {
  none: regText({ ProxyEnable: 0 }),
  manual: regText({ ProxyEnable: 1, ProxyServer: "127.0.0.1:{port}", ProxyOverride: "<local>" }),
  "manual-source": regText({ ProxyEnable: 1, ProxyServer: "127.0.0.1:{port}", ProxyOverride: "<local>;packages.contoso.invalid" }),
  script: regText({ ProxyEnable: 0, AutoConfigURL: "http://127.0.0.1:{port}/proxy.pac" }),
  "stand-in": regText({ ProxyEnable: 1, ProxyServer: "127.0.0.1:{standin}", ProxyOverride: "<local>" }),
  "stand-in-scheme": regText({ ProxyEnable: 1, ProxyServer: "http=127.0.0.1:{standin};https=127.0.0.1:{standin};socks=127.0.0.1:{standin}" }),
  "stand-in-http-only": regText({ ProxyEnable: 1, ProxyServer: "http=127.0.0.1:{standin}" }),
};
/** The made-up company package source `manual-source` leaves out of the proxy (the stand-in npm's offline-source mode waits for it). */
export const HARNESS_SOURCE_HOST = "packages.contoso.invalid";

/**
 * What /usr/sbin/scutil --proxy prints for `values` ({ name: value }; an array is scutil's <array>, its items numbered from 0): the
 * dictionary, each key two spaces in and " : " before its value, as macOS prints it.
 */
export function scutilText(values = {}) {
  const lines = ["<dictionary> {"];
  for (const [name, value] of Object.entries(values)) {
    if (Array.isArray(value)) lines.push(`  ${name} : <array> {`, ...value.map((item, i) => `    ${i} : ${item}`), "  }");
    else lines.push(`  ${name} : ${value}`);
  }
  return `${[...lines, "}"].join("\n")}\n`;
}

// What a Mac with no proxy prints (macOS's own defaults: the simple exceptions, and every proxy off).
const MAC_DEFAULTS = { ExceptionsList: ["*.local", "169.254/16"], FTPPassive: 1, HTTPEnable: 0, HTTPSEnable: 0 };
const macManual = (host, port, more = {}) => ({ ...MAC_DEFAULTS, HTTPSEnable: 1, HTTPSPort: port, HTTPSProxy: host, ...more });

/** The Mac samples: { name: { text, want } }, as WINDOWS_PROXY_SAMPLES. */
export const MAC_PROXY_SAMPLES = {
  "https-on": {
    text: scutilText(macManual("proxy.fabrikam.example", 8443, { HTTPEnable: 1, HTTPPort: 80, HTTPProxy: "web.fabrikam.example" })),
    want: proxy("http://proxy.fabrikam.example:8443", [".local"]),
  },
  "http-only": { text: scutilText({ ...MAC_DEFAULTS, HTTPEnable: 1, HTTPPort: 3128, HTTPProxy: "web.fabrikam.example" }), want: proxy("http://web.fabrikam.example:3128", [".local"]) },
  "https-off": { text: scutilText({ ...MAC_DEFAULTS, HTTPSPort: 8443, HTTPSProxy: "proxy.fabrikam.example" }), want: none },
  script: { text: scutilText({ ...MAC_DEFAULTS, ProxyAutoConfigEnable: 1, ProxyAutoConfigURLString: PAC }), want: script },
  "auto-discovery": { text: scutilText({ ...MAC_DEFAULTS, ProxyAutoDiscoveryEnable: 1 }), want: script },
  "script-and-manual": { text: scutilText(macManual("proxy.fabrikam.example", 8080, { ProxyAutoConfigEnable: 1, ProxyAutoConfigURLString: PAC })), want: proxy("http://proxy.fabrikam.example:8080", [".local"]) },
  exceptions: {
    text: scutilText(macManual("proxy.fabrikam.example", 8080, { ExceptionsList: ["*.local", "169.254/16", "*.corp.fabrikam.example", "intranet", "192.168.40.7", "10.*"] })),
    want: proxy("http://proxy.fabrikam.example:8080", [".local", ".corp.fabrikam.example", "intranet", "192.168.40.7"]),
  },
  none: { text: scutilText(MAC_DEFAULTS), want: none },
  underscore: { text: scutilText(macManual("proxy_fabrikam.example", 8080)), want: none },
  ipv6: { text: scutilText(macManual("fd00::8", 8080)), want: none },
  "user-name": { text: scutilText(macManual("ana@proxy.fabrikam.example", 8080)), want: none },
  "no-port": { text: scutilText({ ...MAC_DEFAULTS, HTTPSEnable: 1, HTTPSProxy: "proxy.fabrikam.example" }), want: none },
  empty: { text: "", want: none },
  // A value bash would run if it were ever expanded: the reader answers none.
  "inject-command": { text: scutilText(macManual("$(touch CANARY)", 8080)), want: none, injection: true },
};

/**
 * The Mac harness's settings files (mac-harness.mjs proxyPhase writes them with {port}: the stand-in Git host's, so nothing that goes
 * through the proxy can reach the network): every host is 127.0.0.1. `none` is every phase's default; `manual` a proxy set in the
 * Mac's network settings; `script` a proxy script.
 */
export const HARNESS_MAC_PROXY_SETTINGS = {
  none: scutilText(MAC_DEFAULTS),
  manual: scutilText(macManual("127.0.0.1", "{port}", { HTTPEnable: 1, HTTPPort: "{port}", HTTPProxy: "127.0.0.1" })),
  script: scutilText({ ...MAC_DEFAULTS, ProxyAutoConfigEnable: 1, ProxyAutoConfigURLString: "http://127.0.0.1:{port}/proxy.pac" }),
};

function main([command, folder, port = "9", standin = port]) {
  if (command !== "write" || !folder || !/^\d+$/.test(port) || !/^\d+$/.test(standin)) {
    console.error("Usage: node tests/installer/proxy-samples.mjs write <folder> [<port>] [<stand-in port>]");
    return 2;
  }
  fs.mkdirSync(folder, { recursive: true });
  for (const [name, { text }] of Object.entries(WINDOWS_PROXY_SAMPLES)) fs.writeFileSync(path.join(folder, `${name}.txt`), text);
  for (const [name, text] of Object.entries(HARNESS_PROXY_SETTINGS)) fs.writeFileSync(path.join(folder, `harness-${name}.txt`), text.replaceAll("{port}", port).replaceAll("{standin}", standin));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
