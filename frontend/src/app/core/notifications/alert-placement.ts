// SPDX-License-Identifier: AGPL-3.0-only
import { DOCUMENT, Injectable, inject } from '@angular/core';

const ALERT = 'TUI-NOTIFICATION-ALERT';
const DIALOG = 'TUI-DIALOG';
/** Pixels kept between a lifted stack and the element it no longer covers. */
const GAP = 8;

/**
 * Notifications stack at the bottom right (see styles.scss). A notification over the element that
 * has the keyboard focus, such as a menu button that got it back from the dialog of an action,
 * lifts the stack just above that element (`data-kn-alerts="lift"`, `--kn-alerts-lift` on the
 * body), or sends it to the top (`"top"`) when lifted it would reach the header, until the last
 * notification has left. The top is the last resort: page header actions sit there.
 *
 * While a dialog is open the stack is at the top anyway, so the check waits for it to leave and for
 * the focus to come back to the page. Focus inside Taiga's portals is left alone: a closing dialog
 * keeps it on its full-screen modal for a moment, and a dropdown closes once its host is covered.
 */
@Injectable({ providedIn: 'root' })
export class AlertPlacement {
  private readonly document = inject(DOCUMENT);
  private started = false;

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const body = this.document.body;
    new MutationObserver((records) => {
      const has = (list: NodeList, name: string) =>
        [...list].some(
          (node) =>
            node.nodeName === name ||
            (node instanceof Element && node.querySelector(name) !== null),
        );
      if (records.some((r) => has(r.removedNodes, ALERT)) && !body.querySelector(ALERT)) {
        delete body.dataset['knAlerts'];
        body.style.removeProperty('--kn-alerts-lift');
      }
      if (records.some((r) => has(r.addedNodes, ALERT) || has(r.removedNodes, DIALOG))) {
        this.check();
      }
    }).observe(body, { childList: true, subtree: true });
    this.document.addEventListener('focusin', () => this.check());
  }

  private check(): void {
    const body = this.document.body;
    const focused = this.document.activeElement;
    if (
      body.dataset['knAlerts'] ||
      body.querySelector(DIALOG) ||
      !(focused instanceof HTMLElement) ||
      focused === body ||
      focused.closest('tui-popups, tui-modal, tui-dropdown')
    ) {
      return;
    }
    const alerts = [...body.querySelectorAll<HTMLElement>(ALERT)].map(box);
    const target = focused.getBoundingClientRect();
    if (!alerts.some((alert) => overlaps(alert, target))) {
      return;
    }
    const top = Math.min(...alerts.map((alert) => alert.top));
    const bottom = Math.max(...alerts.map((alert) => alert.bottom));
    const lift = bottom - target.top + GAP;
    const header = body.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    if (top - lift >= header + GAP) {
      const last = body.querySelectorAll<HTMLElement>(ALERT);
      const margin = parseFloat(getComputedStyle(last[last.length - 1]).marginBlockEnd) || 0;
      body.style.setProperty('--kn-alerts-lift', `${Math.ceil(margin + lift)}px`);
      body.dataset['knAlerts'] = 'lift';
    } else {
      body.dataset['knAlerts'] = 'top';
    }
  }
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Offsets ignore the slide-in transform the alert starts with. */
function box(alert: HTMLElement): Box {
  const origin = alert.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
  const left = origin.left + alert.offsetLeft;
  const top = origin.top + alert.offsetTop;
  return { left, right: left + alert.offsetWidth, top, bottom: top + alert.offsetHeight };
}

function overlaps(a: Box, b: Box): boolean {
  return a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;
}
