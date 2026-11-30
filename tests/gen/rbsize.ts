import { rulebookMarkdown } from "@/lib/rulebook";
const t = rulebookMarkdown();
console.log(Buffer.byteLength(t, "utf8"), t.split("\n")[0], /Mentor/.test(t), /alliance synerg/i.test(t));
