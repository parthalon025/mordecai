// Shared Boss Rooms vote fixtures for the boss-* specs.
export const frameText = (page) => page.frame({ url: /\/v1\/dev\// }).evaluate(() => document.body.innerText);
export const VOTERS = ["avery.brooks", "priya.shah", "marcus.lee", "elena.ruiz", "jordan.park", "sam.okafor", "taylor.reed", "riley.chen"].map((x) => x + "@contoso.com");
export const V2 = [["Restorative", "Communication", "Command"], ["Restorative", "Communication", "Deliberative"], ["Restorative", "Communication", "Deliberative"], ["Restorative", "Deliberative", "Communication"], ["Command", "Communication", "Restorative"], ["Command", "Communication", "Strategic"], ["Empathy", "Strategic", "Restorative"], ["Empathy", "Communication", "Strategic"]];
export const V1 = V2.map((b, i) => (i === 0 ? ["Restorative", "Communication", "Strategic"] : i === 4 ? ["Empathy", "Communication", "Restorative"] : b));
export const MOSTS = ["A", "A", "A", "A", "B", "B", "C", "D"];
export const vote = (page, voter, picks, why, want, most) => page.evaluate(([v, p, w, wl, m]) => window.__e2e.vote(v, p, w, wl, m), [voter, picks, why, want, most]);
