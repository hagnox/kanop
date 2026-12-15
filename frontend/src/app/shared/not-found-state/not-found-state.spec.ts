// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { NotFoundState } from './not-found-state';

describe('NotFoundState', () => {
  let fixture: ComponentFixture<NotFoundState>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        NotFoundState,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              t: 'Gone',
              m: 'It does not exist.',
              project: { backToProjects: 'Back to projects' },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter([]), provideTaiga()],
    }).compileComponents();

    fixture = TestBed.createComponent(NotFoundState);
    fixture.componentRef.setInput('titleKey', 't');
    fixture.componentRef.setInput('messageKey', 'm');
    fixture.componentRef.setInput('messageTestId', 'msg');
    fixture.componentRef.setInput('backLinkTestId', 'back');
    await fixture.whenStable();
  });

  it('shows the title, the message and a primary link back to the projects', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('h4')?.textContent).toBe('Gone');
    expect(el('msg')?.textContent).toBe('It does not exist.');
    const back = el('back');
    expect(back?.getAttribute('href')).toBe('/projects');
    expect(back?.getAttribute('appearance')).toBe('primary');
    expect(back?.textContent).toContain('Back to projects');
  });
});
