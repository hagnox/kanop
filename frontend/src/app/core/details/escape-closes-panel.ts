// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whether an Escape pressed in a details panel is for the panel. A Taiga dropdown (actions menu,
 * select) takes the key first. Its trigger's `aria-expanded` can already be false while the
 * dropdown is still in the DOM (leave animation), so both are checked: otherwise Escape on an
 * open menu sometimes closed the whole panel.
 */
export function escapeClosesPanel(event: Event): boolean {
  const target = event.target as HTMLElement | null;
  return (
    !target?.closest('[aria-expanded="true"]') &&
    !target?.ownerDocument.querySelector('tui-dropdown')
  );
}
