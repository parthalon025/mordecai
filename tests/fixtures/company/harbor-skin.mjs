// A company's own Skin, as a company file carries it (docs/specs/schemas/skin-1.x1.0.schema.json): Harbor, an
// invented one, for tests only. A company would start from the plain Skin and give some terms its own words, so
// it is made from the plain Skin the app has (passed in: the registry's PLAIN), with a dark look and a blue primary.
// The logic suites (company-model, company-store) and the e2e (skins, company-setup) share it.

/** Harbor's own words for the navigation's terms; every other term keeps the plain word. */
export const HARBOR_WORDS = {
  party: { one: "Crew", many: "Crews" },
  guild: { one: "Fleet", many: "Fleets" },
  crawler: { one: "Deckhand", many: "Deckhands" },
};

/** Harbor's primary colour, which tells its look apart from every built-in Skin's. */
export const HARBOR_PRIMARY = "oklch(0.62 0.13 230)";

/** The Harbor Skin's data, made from the plain Skin `plain`. */
export function harborSkin(plain) {
  const base = structuredClone(plain);
  return {
    id: "harbor",
    name: "Harbor",
    product: "Harborlight",
    words: { ...base.words, ...structuredClone(HARBOR_WORDS) },
    labels: base.labels,
    look: {
      scheme: "dark",
      tokens: {
        ...base.look.tokens,
        background: "oklch(0.2 0.03 240)",
        foreground: "oklch(0.97 0.01 240)",
        card: "oklch(0.25 0.03 240)",
        "card-foreground": "oklch(0.97 0.01 240)",
        popover: "oklch(0.25 0.03 240)",
        "popover-foreground": "oklch(0.97 0.01 240)",
        primary: HARBOR_PRIMARY,
        "primary-foreground": "oklch(0.99 0 0)",
        muted: "oklch(0.3 0.03 240)",
        "muted-foreground": "oklch(0.75 0.02 240)",
        border: "oklch(1 0 0 / 12%)",
        input: "oklch(1 0 0 / 15%)",
        ring: HARBOR_PRIMARY,
      },
      announcer: { font: "sans", caps: true },
      logo: "Flag",
      icons: { ...base.look.icons, party: "Flag", guilds: "Shield" },
    },
  };
}
