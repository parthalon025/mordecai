# Architecture map renderer

These scripts draw the diagrams in `docs/architecture/` from the spec, on full pages with official Microsoft icons.

- `layout.py`: where each card, boundary and arrow sits, per view.
- `render.py`: draws the views. It writes the preview SVGs, the `.drawio` file and the diagrams inside the `.html` file, then runs `pictures.mjs`.
- `pictures.mjs`: turns the previews into the PNG pictures in `docs/architecture/images/`, which the repository's README shows. It needs Node and Playwright.
- `icons/`: the icons. `icons/SOURCES.md` says where each one comes from.

## Rebuild after changing the spec

1. Run the architecture-maps skill's `archmap.py build <spec> --out docs/architecture --replace-draft`. It rewrites the package text.
2. Run `python3 docs/architecture/tools/render.py`. It replaces the diagrams with the full-page versions and retakes the README pictures.
3. If a view was added, removed or renamed, or what a map shows changed, update its picture and description in `README.md` ("What you need", "Your data and privacy" and "For developers" → "Architecture").

Always run step 2 after step 1, because step 1 puts the plain diagrams back. `render.py` needs only Python 3 to draw the maps; the pictures step also needs Node and Playwright, and if they are missing it warns and leaves the old pictures. It prints a warning when a label overlaps a card or an arrow crosses a card. Fix those in `layout.py`.

When you add a node to the spec, give it a place in `layout.py`, or `render.py` stops with "node … has no place in layout.py".
