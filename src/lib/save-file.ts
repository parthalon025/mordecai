// Saving a file through the browser's own download. The one place that builds the download link
// (tests/lint/check.mjs fails when other app code does). Not every host allows downloads, and a page cannot see whether one happened.

/** Hands a blob to the browser as a download named `file`. */
export function saveBlob(blob: Blob, file: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.style.display = "none";
  document.body.append(a);
  a.click();
  a.remove();
  // FileSaver's interval: a slow device may not have read a large blob after 1s.
  setTimeout(() => URL.revokeObjectURL(url), 40_000);
}

export function saveTextFile(text: string, file: string) {
  saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), file);
}
