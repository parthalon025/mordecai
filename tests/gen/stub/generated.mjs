// The logic suites' stand-in for the generated connector clients (generated/services), in the bundle as "./generated.mjs"
// (tests/gen/bundle.mjs). Every operation of every client answers, and each call goes in one ordered log. Without a script an
// operation answers today's fixed failure. A suite sets answers and reads the log through tests/gen/lib/connectors.ts.
export const DEFAULT_ANSWER = Object.freeze({ success: false, error: Object.freeze({ status: 404, message: "stub" }) });
const fresh = () => ({ success: false, error: { status: 404, message: "stub" } }); // a copy per call: a suite editing one answer never changes the next

const answers = new Map(); // "<connector>.<operation>" -> an answer value, or a function of the call's arguments
const log = []; // { connector, operation, args }, in call order, across every connector
const key = (connector, operation) => `${connector}.${operation}`;

export const connectorScript = {
  answer(connector, operation, answer) { answers.set(key(connector, operation), answer); },
  calls() { return log.map((c) => ({ ...c, args: [...c.args] })); },
  reset() { answers.clear(); log.length = 0; },
};

const service = (connector) => new Proxy({}, {
  // A symbol (a Promise or a printer probing the object) is no operation; a name is, and each call is logged before it answers.
  get: (_, operation) => typeof operation === "symbol" ? undefined : async (...args) => {
    log.push({ connector, operation, args });
    const set = answers.get(key(connector, operation));
    return typeof set === "function" ? set(...args) : set === undefined ? fresh() : set;
  },
});

export const OneDriveforBusinessService = service("OneDriveforBusinessService");
export const Office365UsersService = service("Office365UsersService");
export const Office365OutlookService = service("Office365OutlookService");
export const MicrosoftCopilotStudioService = service("MicrosoftCopilotStudioService");
export const MicrosoftFormsService = service("MicrosoftFormsService");
export const ExcelOnlineBusinessService = service("ExcelOnlineBusinessService");
export const SharePointOnlineService = service("SharePointOnlineService");
export const ExcelOnline_Business_Service = service("ExcelOnline_Business_Service");
export const SharePointService = service("SharePointService");
