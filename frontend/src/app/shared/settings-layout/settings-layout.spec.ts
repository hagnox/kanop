// SPDX-License-Identifier: AGPL-3.0-only
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { SettingsFrame, SettingsLayout } from './settings-layout';

@Component({ template: '<p data-testid="child">child</p>' })
class Child {}

describe('SettingsLayout', () => {
  async function open(frame: SettingsFrame): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [TranslocoTestingModule.forRoot({ langs: { en: {} } })],
      providers: [
        provideTaiga(),
        provideRouter([
          {
            path: 'settings',
            component: SettingsLayout,
            data: { settingsFrame: frame },
            children: [{ path: '**', component: Child }],
          },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/settings/team');
    return harness.routeNativeElement!;
  }

  it('frames the pages at the page width, each page bringing its header', async () => {
    const host = await open({ testId: 'kn-settings-page' });
    const page = host.querySelector('[data-testid="kn-settings-page"]')!;
    expect(page.classList).toContain('kn-page');
    expect(page.querySelector('[data-testid="child"]')).toBeTruthy();
    expect(page.querySelector('kn-page-header')).toBeNull();
    expect(page.querySelector('.kn-page-narrow')).toBeNull();
    expect(page.querySelector('nav, tui-tabs')).toBeNull();
  });
});
