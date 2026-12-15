// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { ProjectContext } from '../../../core/project/project-context';
import { ReportsPage } from './reports-page';

describe('ReportsPage', () => {
  async function render(type: 'SCRUM' | 'KANBAN'): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [
        ReportsPage,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideTaiga(),
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ProjectContext, useValue: { project: signal({ id: 5, pkey: 'KAN', type }) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ReportsPage);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the velocity and parking lot of a Scrum project', async () => {
    const page = await render('SCRUM');
    expect(page.querySelector('kn-scrum-reports')).toBeTruthy();
    expect(page.querySelector('kn-project-reports')).toBeNull();
  });

  it('shows the flow metrics of a Kanban project', async () => {
    const page = await render('KANBAN');
    expect(page.querySelector('kn-project-reports')).toBeTruthy();
    expect(page.querySelector('kn-scrum-reports')).toBeNull();
  });
});
