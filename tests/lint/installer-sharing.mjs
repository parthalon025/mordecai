// The installer lint's proof of the sharing words and the link test (spec #295, ticket #297), run by tests/lint/installer.mjs in the
// gate. The setup Module (scripts/install/setup-check.mjs) decides, for all three routes, whether a share link was made (shareLink),
// what a refused share says (shareStop), what the closing words say about who can open the link (shareClosing), and the setting and
// the offer's words. Nothing calls them yet; these fixtures hold every sentence, character for character, so a reworded one turns the
// gate red, not a Manager's inbox. Each fixture is shown on the Module's own functions, then the four commands (share-link,
// share-stop, share-offer, share-closing) are run as child processes with hostile text on standard input.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ROUTE_WORDS,
  SHARE_LATER,
  SHARE_OFFER_BUTTON,
  SHARE_OFFER_QUESTION,
  shareClosing,
  shareLink,
  shareStop,
} from "../../scripts/install/setup-check.mjs";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CHECK = path.join(APP, "scripts/install/setup-check.mjs");

// A link's own words: the same web address as the stand-in tool prints for the app (/play/) and for a share (/share/).
const OWN = "https://apps.example.com/play/app-1";
const SHARE = "https://apps.example.com/share/app-1";
const ESC = String.fromCharCode(27);

const BASE_LINK = "Microsoft didn't make a link for your whole organization. Mordecai is published and works for you. Your IT admin may have turned off sharing with the whole organization: that is theirs to change.";
const BASE_PEOPLE = (emails) =>
  `Sharing with ${emails} didn't work, so these people were not added. Check that each address is a work email address, typed right, and separated by commas. A guest account or an address outside your organization may be refused: that is for your IT admin to allow.`;
const PASTE = "so you can paste it into an email or chat";
const AGAIN = "Setup asks about sharing again the next time you update Mordecai.";

export const EMAILS = "ana@example.com,ben@example.com";
export const STATES = ["link", "people", "just-me", "failed", "update", "update-people", "update-failed"];
// The sentence before the link and the paragraph after it, per state (no promise is made for an icon: spec #295).
export const CLOSING_WORDS = (emails) => ({
  link: { before: `Its link is copied, ${PASTE}:`, after: "" },
  people: { before: `Its link is copied. Only you and the people you shared it with (${emails}) can open it:`, after: "" },
  "just-me": { before: "Its link is copied. Only you can open it for now:", after: 'To let others open it later, see "Share it later" in INSTALL.md.' },
  failed: { before: "Its link is copied. Only you can open it for now, because sharing didn't work:", after: AGAIN },
  update: { before: "Its link is copied. It opens for you and for anyone who already has access:", after: "" },
  "update-people": { before: `Its link is copied. It opens for you, for ${emails} and for anyone who already has access:`, after: "" },
  "update-failed": { before: "Its link is copied. It opens for you and for anyone who already has access:", after: `Sharing didn't work this time. ${AGAIN}` },
});

// What a Manager or Microsoft can put into a line: every character a command interpreter reads, an accent, a quote of each kind.
const HOSTILE_ADDRESS = "a&b%PATH%^c|d$HOME`tick`'single\"double\\back@example.com";
const HOSTILE_SAID = "Zoë said: refusé & 100% | ^ $HOME `date` 'a' \"b\" \\ end";

const ASCII = { test: (text) => [...text].every((c) => c === "\n" || (c >= " " && c <= "~")) };
// A route key's details sentence: the window phrase as ROUTE_WORDS has it, its first letter a capital, then "shows the details.".
const detailsFor = (route) => (route === "node" ? "" : `\n\nThe ${ROUTE_WORDS[route].replace(/^the /, "")} shows the details.`);

export function sharingFailures() {
  const failures = [];
  let fixtures = 0;
  const same = (what, got, want) => {
    fixtures++;
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`self-test: ${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
  };
  const holds = (what, ok, detail) => {
    fixtures++;
    if (!ok) failures.push(`self-test: ${what}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
  };

  // ---- shareLink: a link counts as made only when the tool exited 0 and printed a web address that is not the app's own ----
  for (const [what, output, code, own, want] of [
    ["exit 0 with a share address", `Share link created. Share URL:\n${SHARE}\n`, 0, OWN, SHARE],
    ["exit 0 with no address", "Share link created, but there is nothing to show.\n", 0, OWN, ""],
    ["exit 0 and nothing printed", "", 0, OWN, ""],
    ["exit 1 with an address", `Share URL:\n${SHARE}\n`, 1, OWN, ""],
    ["exit 2 with an address", `${SHARE}\n`, 2, OWN, ""],
    ["exit 0 with only the app's own link", `Play URL: ${OWN}\n`, 0, OWN, ""],
    ["exit 0 with only the app's own link and one trailing slash printed", `Play URL: ${OWN}/\n`, 0, OWN, ""],
    ["exit 0 with only the app's own link and one trailing slash given", `Play URL: ${OWN}\n`, 0, `${OWN}/`, ""],
    ["the app's own link first and a share address after it", `Play URL: ${OWN}\nShare URL: ${SHARE}\n`, 0, OWN, SHARE],
    ["a share address first and the app's own link after it (the first wins)", `Share URL: ${SHARE}\nPlay URL: ${OWN}\n`, 0, OWN, SHARE],
    ["two share addresses (the first wins)", `${SHARE}\nhttps://apps.example.com/share/other\n`, 0, OWN, SHARE],
    ["an app link that only starts like the share address", `${OWN}-extra\n`, 0, OWN, `${OWN}-extra`],
    ["an empty app link accepts any address", `Play URL: ${OWN}\n`, 0, "", OWN],
    ["colour codes around the address", `Share URL: ${ESC}[36m${SHARE}${ESC}[39m\n`, 0, OWN, SHARE],
    ["CRLF around the address", `Share link created. Share URL:\r\n${SHARE}\r\n`, 0, OWN, SHARE],
    ["an address in quotes and angle brackets", `link "${SHARE}" and <${SHARE}>\n`, 0, OWN, SHARE],
    ["a bare web address that is not https", "http://apps.example.com/share/app-1\n", 0, OWN, ""],
  ]) same(`shareLink: ${what}`, shareLink(output, code, own), want);

  // ---- shareStop: the stop for a refused link and for a refused share with named people ----
  for (const route of ["ps", "node", "mac"]) {
    for (const said of ["", "Boom: not allowed (code 7)", HOSTILE_SAID]) {
      const block = said ? `\n\nMicrosoft said: ${said}` : "";
      same(`shareStop link ${route}${said ? " with a Microsoft line" : ""}`, shareStop("link", said, "", route), `${BASE_LINK}${block}${detailsFor(route)}`);
      same(`shareStop people ${route}${said ? " with a Microsoft line" : ""}`, shareStop("people", said, EMAILS, route), `${BASE_PEOPLE(EMAILS)}${block}${detailsFor(route)}`);
    }
  }
  same("shareStop link ps, exact text", shareStop("link", "Boom", "", "ps"), `${BASE_LINK}\n\nMicrosoft said: Boom\n\nThe black window shows the details.`);
  same("shareStop link mac, exact text", shareStop("link", "Boom", "", "mac"), `${BASE_LINK}\n\nMicrosoft said: Boom\n\nThe Terminal window shows the details.`);
  same("shareStop people node, exact text", shareStop("people", "Boom", EMAILS, "node"), `${BASE_PEOPLE(EMAILS)}\n\nMicrosoft said: Boom`);
  holds("shareStop link names no address, whatever is passed", !/@|example\.com/.test(shareStop("link", "", EMAILS, "ps")), shareStop("link", "", EMAILS, "ps"));
  holds("shareStop: 'Microsoft said:' only when a line was given", ["link", "people"].every((kind) => ["ps", "node", "mac"].every((route) => !shareStop(kind, "", EMAILS, route).includes("Microsoft said:") && shareStop(kind, "x", EMAILS, route).includes("Microsoft said: x"))));
  holds("shareStop: the node route has no 'shows the details' sentence", ["link", "people"].every((kind) => !shareStop(kind, "x", EMAILS, "node").includes("shows the details")));
  holds("shareStop: the window phrase of ps and mac is ROUTE_WORDS's", ["ps", "mac"].every((route) => shareStop("link", "", "", route).endsWith(`The ${ROUTE_WORDS[route].replace(/^the /, "")} shows the details.`)));
  holds("shareStop: an unknown kind or route is refused", ["kind", "route"].every((what) => {
    try {
      shareStop(what === "kind" ? "other" : "link", "", "", what === "route" ? "other" : "ps");
      return false;
    } catch {
      return true;
    }
  }));

  // ---- shareClosing: the sentence before the link and the paragraph after it, per state ----
  for (const state of STATES) {
    const want = CLOSING_WORDS(EMAILS)[state];
    same(`shareClosing ${state} with a link`, shareClosing(state, EMAILS, true), want);
    // With no link at all setup says nothing about one, and the paragraph after it still appears.
    same(`shareClosing ${state} with no link`, shareClosing(state, EMAILS, false), { before: "", after: want.after });
  }
  holds("shareClosing: no update state says 'Only you'", ["update", "update-people", "update-failed"].every((state) => !/only you/i.test(shareClosing(state, EMAILS, true).before + shareClosing(state, EMAILS, true).after)));
  holds("shareClosing: the first-install states that are not 'link' say 'Only you'", ["people", "just-me", "failed"].every((state) => shareClosing(state, EMAILS, true).before.includes("Only you")));
  holds("shareClosing: an unknown state is refused", (() => {
    try {
      shareClosing("other", "", true);
      return false;
    } catch {
      return true;
    }
  })());

  // ---- Properties of the Module's own words ----
  const everything = [];
  for (const route of ["ps", "node", "mac"]) for (const said of ["", "x"]) for (const kind of ["link", "people"]) everything.push(shareStop(kind, said, EMAILS, route));
  for (const state of STATES) for (const hasLink of [true, false]) everything.push(...Object.values(shareClosing(state, EMAILS, hasLink)));
  everything.push(SHARE_LATER, SHARE_OFFER_QUESTION, SHARE_OFFER_BUTTON);
  holds("the Module's own sharing words are plain ASCII", everything.every((text) => ASCII.test(text)), everything.find((text) => !ASCII.test(text)));
  holds("no sharing word names an `ms app` command line", everything.every((text) => !/\bms app\b/i.test(text)), everything.find((text) => /\bms app\b/i.test(text)));
  const withPaste = STATES.filter((state) => shareClosing(state, EMAILS, true).before.includes(PASTE) || shareClosing(state, EMAILS, true).after.includes(PASTE));
  same(`"${PASTE}" appears in the link state only`, withPaste, ["link"]);
  holds(`"${PASTE}" appears in no stop`, everything.filter((text) => text.includes(PASTE)).length === 1, everything.filter((text) => text.includes(PASTE)));
  same("the setting's name", SHARE_LATER, "share-later");
  same("the offer's question", SHARE_OFFER_QUESTION, "Share it with specific people instead?");
  same("the offer's button", SHARE_OFFER_BUTTON, "Share with people");
  // A Microsoft line with an accent, and the typed addresses with every character a shell reads, come out unchanged.
  holds("an accented Microsoft line comes out unchanged", shareStop("link", HOSTILE_SAID, "", "ps").includes(`Microsoft said: ${HOSTILE_SAID}`));
  holds("hostile typed addresses come out unchanged", shareStop("people", "", HOSTILE_ADDRESS, "ps").includes(`Sharing with ${HOSTILE_ADDRESS} didn't work`) && shareClosing("people", HOSTILE_ADDRESS, true).before.includes(`(${HOSTILE_ADDRESS})`));

  // ---- The four commands, run as child processes ----
  // Everything on the command line is a fixed word or digits; whatever a Manager or Microsoft typed travels on standard input.
  const run = (args, input = "") => {
    holds(`the command line is only fixed words and digits (${args.join(" ")})`, args.every((word) => /^[A-Za-z0-9-]+$/.test(word)), args);
    return spawnSync(process.execPath, [CHECK, ...args], { input, encoding: "utf8" });
  };
  const ok = (what, result, text) => same(`${what}: exit and output`, { status: result.status, stdout: result.stdout }, { status: 0, stdout: text ? `${text}\n` : "" });
  // share-link <exit-code>: the app's own link on line 1, the call's output after it.
  ok("share-link 0 with a share address", run(["share-link", "0"], `${OWN}\nPlay URL: ${OWN}\nShare URL: ${SHARE}\n`), SHARE);
  same("share-link 0 with no address: nothing, exit 1", ((r) => ({ status: r.status, stdout: r.stdout }))(run(["share-link", "0"], `${OWN}\nnothing here\n`)), { status: 1, stdout: "" });
  same("share-link 1 with an address: nothing, exit 1", ((r) => ({ status: r.status, stdout: r.stdout }))(run(["share-link", "1"], `${OWN}\n${SHARE}\n`)), { status: 1, stdout: "" });
  ok("share-link with an empty first line (the app's link was not read)", run(["share-link", "0"], `\n${OWN}\n`), OWN);
  ok("share-link with CRLF and colour codes", run(["share-link", "0"], `${OWN}\r\nShare URL: ${ESC}[36m${SHARE}${ESC}[39m\r\n`), SHARE);
  same("share-link without an exit code is usage, exit 2", run(["share-link"], `${OWN}\n${SHARE}\n`).status, 2);
  same("share-link with a word for an exit code is usage, exit 2", run(["share-link", "zero"], `${OWN}\n${SHARE}\n`).status, 2);
  // share-stop <kind> <route>: the typed addresses on line 1, Microsoft's line on line 2.
  for (const route of ["ps", "node", "mac"]) {
    ok(`share-stop link ${route} with hostile text`, run(["share-stop", "link", route], `${HOSTILE_ADDRESS}\n${HOSTILE_SAID}\n`), shareStop("link", HOSTILE_SAID, HOSTILE_ADDRESS, route));
    ok(`share-stop people ${route} with hostile text`, run(["share-stop", "people", route], `${HOSTILE_ADDRESS}\n${HOSTILE_SAID}\n`), shareStop("people", HOSTILE_SAID, HOSTILE_ADDRESS, route));
    ok(`share-stop people ${route} with CRLF and no Microsoft line`, run(["share-stop", "people", route], `${EMAILS}\r\n`), shareStop("people", "", EMAILS, route));
  }
  ok("share-stop link with nothing on standard input", run(["share-stop", "link", "ps"], ""), shareStop("link", "", "", "ps"));
  same("share-stop with an unknown kind is usage, exit 2", run(["share-stop", "other", "ps"], "\n").status, 2);
  same("share-stop with an unknown route is usage, exit 2", run(["share-stop", "link", "other"], "\n").status, 2);
  // share-offer: the question on line 1, the button on line 2.
  ok("share-offer", run(["share-offer"]), `${SHARE_OFFER_QUESTION}\n${SHARE_OFFER_BUTTON}`);
  // share-closing <state> <has-link> <before|after>: the typed addresses on line 1.
  for (const state of STATES) {
    for (const [hasLink, word] of [[true, "1"], [false, "0"]]) {
      for (const part of ["before", "after"]) {
        ok(`share-closing ${state} ${word} ${part}`, run(["share-closing", state, word, part], `${HOSTILE_ADDRESS}\n`), shareClosing(state, HOSTILE_ADDRESS, hasLink)[part]);
      }
    }
  }
  same("share-closing with an unknown state is usage, exit 2", run(["share-closing", "other", "1", "before"], "\n").status, 2);
  same("share-closing with an unknown part is usage, exit 2", run(["share-closing", "link", "1", "middle"], "\n").status, 2);
  same("share-closing with an unknown has-link is usage, exit 2", run(["share-closing", "link", "maybe", "before"], "\n").status, 2);

  sharingFailures.fixtures = fixtures;
  return failures;
}
