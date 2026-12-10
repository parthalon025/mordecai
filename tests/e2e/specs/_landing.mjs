// The deep-link landing (src/lib/deep-link.ts), as the Manager sees it on a Crawler's sheet.

/**
 * True once the section with this id holds focus and its top sits just under the top bar and the sheet's jump bar,
 * inside the window; false if that doesn't happen within `timeout`. Polled, not settled: a smooth scroll is no
 * animation the settled signal sees.
 */
export async function landedOnSheet(page, id, timeout) {
  return page
    .frame({ url: /\/v1\/dev\// })
    .waitForFunction(
      (id) => {
        const el = document.getElementById(id);
        const bar = document.querySelector("main nav[aria-label$=\"'s sheet\"]");
        if (!el || !bar || document.activeElement !== el) return false;
        const top = el.getBoundingClientRect().top;
        const under = bar.getBoundingClientRect().bottom;
        return top >= under - 1 && top <= under + 40 && top < window.innerHeight;
      },
      id,
      { timeout },
    )
    .then(
      () => true,
      () => false,
    );
}
