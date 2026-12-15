// SPDX-License-Identifier: AGPL-3.0-only
import { SECTION_HEADING_CLASS } from './markdown-render';

/** The element around a section of the rendered page, outlined in write mode. */
export const SECTION_BLOCK_CLASS = 'kn-md-section-block';

/** The section block of the text before the first heading (the whole page when it has none). */
export const INTRO_BLOCK_CLASS = 'kn-md-intro-block';

/**
 * Wraps each section of the rendered page in a `<section>`: from a section heading to the next one
 * of the same or a higher level, so a section holds its sub-sections, as the server cuts them
 * (`DocSections`). The text before the first heading is the intro, a block of its own like the
 * server's level 0 section. The nodes are moved, not copied: ids, listeners and mounted components
 * stay. Returns the function that puts the nodes back as they were.
 */
export function wrapSections(root: HTMLElement): () => void {
  const document = root.ownerDocument;
  const restoreFocus = keepFocus(root);
  const open: { level: number; element: HTMLElement }[] = [];
  const nodes = [...root.childNodes];
  const firstHeading = nodes.findIndex(isSectionHeading);
  const intro = nodes.slice(0, firstHeading < 0 ? nodes.length : firstHeading);
  if (intro.some((node) => node.textContent?.trim() || node instanceof HTMLElement)) {
    const section = document.createElement('section');
    section.classList.add(SECTION_BLOCK_CLASS, INTRO_BLOCK_CLASS);
    root.insertBefore(section, intro[0]);
    section.append(...intro);
  }
  for (const node of nodes) {
    if (isSectionHeading(node)) {
      const level = Number(node.tagName.slice(1));
      while (open.length > 0 && open[open.length - 1].level >= level) {
        open.pop();
      }
      const section = document.createElement('section');
      section.classList.add(SECTION_BLOCK_CLASS);
      if (open.length > 0) {
        open[open.length - 1].element.append(section);
      } else {
        root.insertBefore(section, node);
      }
      section.append(node);
      open.push({ level, element: section });
    } else if (open.length > 0) {
      open[open.length - 1].element.append(node);
    }
  }
  restoreFocus();
  return () => {
    const restore = keepFocus(root);
    // Innermost first, so that each section is put back into a parent still in place.
    for (const section of [...root.querySelectorAll(`.${SECTION_BLOCK_CLASS}`)].reverse()) {
      section.replaceWith(...section.childNodes);
    }
    restore();
  };
}

function isSectionHeading(node: Node): node is HTMLElement {
  return node instanceof HTMLElement && node.classList.contains(SECTION_HEADING_CLASS);
}

/**
 * Moving a node drops the focus it holds (a heading reached from the outline, an edit button):
 * the returned function gives it back.
 */
function keepFocus(root: HTMLElement): () => void {
  const focused = root.ownerDocument.activeElement;
  if (!(focused instanceof HTMLElement) || !root.contains(focused)) {
    return () => undefined;
  }
  return () => {
    if (focused.isConnected && root.ownerDocument.activeElement !== focused) {
      focused.focus({ preventScroll: true });
    }
  };
}
