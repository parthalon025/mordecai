// Runs every logic suite on a company file, as a Manager's app does once it has read one (injected by
// run.sh, ahead of the suite's own imports). The app bundles no company's model: run.sh points
// "company-file-in-effect" at Microsoft's file (docs/specs/companies/) or, for <suite>@test-company,
// at the test company's (tests/fixtures/company/).
import { readCompanyFile, runOnCompanyModel } from "@/lib/company-model";
import FILE from "company-file-in-effect";

const read = readCompanyFile(FILE);
if (!read.ok) throw new Error(`The company file in effect has problems: ${read.problems.join(" ")}`);
runOnCompanyModel(read.model);
