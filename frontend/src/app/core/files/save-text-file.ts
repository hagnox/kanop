// SPDX-License-Identifier: AGPL-3.0-only
/** Saves a text built in the page as a file, through a temporary link to a Blob. */
export function saveTextFile(doc: Document, fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // The click starts the download synchronously; the address is freed on the next task.
  setTimeout(() => URL.revokeObjectURL(url));
}
