// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTaiga } from '@taiga-ui/core';
import { DetailsDrawer } from './details-drawer';

@Component({
  imports: [DetailsDrawer],
  template: `
    <kn-details-drawer [open]="open()" [focus]="focus()">
      <p data-testid="main">main</p>
      <ng-container ngProjectAs="[knDetails]">
        @if (open()) {
          <p data-testid="details-body">details</p>
        }
      </ng-container>
    </kn-details-drawer>
  `,
})
class Host {
  readonly open = signal(false);
  readonly focus = signal(false);
}

describe('DetailsDrawer', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTaiga()] }));

  it('shows the details in a drawer only when open, next to the page content', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const view = root.querySelector('kn-details-drawer')!;
    expect(root.querySelector('[data-testid="main"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="kn-details-drawer"]')).toBeNull();

    fixture.componentInstance.open.set(true);
    await fixture.whenStable();

    expect(
      root.querySelector(
        'tui-drawer[data-testid="kn-details-drawer"] [data-testid="details-body"]',
      ),
    ).not.toBeNull();
    expect(view.classList).toContain('open');
  });

  it('widens the drawer in focus mode', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const drawer = () => root.querySelector('[data-testid="kn-details-drawer"]')!;
    expect(drawer().classList).not.toContain('drawer_focus');

    fixture.componentInstance.focus.set(true);
    await fixture.whenStable();

    expect(drawer().classList).toContain('drawer_focus');
  });

  it('closes the last registered panel on Escape from the page, not from a field', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.open.set(true);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const drawer = fixture.debugElement.query(
      (node) => node.componentInstance instanceof DetailsDrawer,
    ).componentInstance as DetailsDrawer;
    const outer = { requestClose: vi.fn() };
    const inner = { requestClose: vi.fn() };
    drawer.register(outer);
    const unregisterInner = drawer.register(inner);
    const escape = () => new KeyboardEvent('keydown', { key: 'Escape', bubbles: true });

    root.querySelector('[data-testid="main"]')!.dispatchEvent(escape());
    expect(inner.requestClose).toHaveBeenCalledOnce();
    expect(outer.requestClose).not.toHaveBeenCalled();

    const field = document.createElement('input');
    root.querySelector('[data-testid="main"]')!.append(field);
    field.dispatchEvent(escape());
    expect(inner.requestClose).toHaveBeenCalledOnce();

    unregisterInner();
    root.querySelector('[data-testid="main"]')!.dispatchEvent(escape());
    expect(outer.requestClose).toHaveBeenCalledOnce();
  });
});
