// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { LinkToast, LinkToastData } from './link-toast';

@Component({ template: '' })
class Backlog {}

describe('LinkToast', () => {
  let fixture: ComponentFixture<LinkToast>;
  const complete = vi.fn();

  beforeEach(async () => {
    complete.mockClear();
    const data: LinkToastData = {
      text: 'Story KAN-12 created in the sandbox.',
      link: 'Open KAN-12',
      commands: ['/projects', 'KAN', 'backlog'],
      queryParams: { story: 30 },
    };
    await TestBed.configureTestingModule({
      imports: [LinkToast],
      providers: [
        provideRouter([{ path: 'projects/:key/backlog', component: Backlog }]),
        { provide: POLYMORPHEUS_CONTEXT, useValue: { data, $implicit: { complete } } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(LinkToast);
    await fixture.whenStable();
  });

  it('says what happened and links to the item, closing once followed', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Story KAN-12 created in the sandbox.');
    const link = host.querySelector<HTMLAnchorElement>('[data-testid="kn-link-toast-link"]')!;
    expect(link.textContent?.trim()).toBe('Open KAN-12');
    expect(link.getAttribute('href')).toBe('/projects/KAN/backlog?story=30');
    link.click();
    expect(complete).toHaveBeenCalled();
  });
});
