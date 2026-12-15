// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { story } from '../../../core/backlog/testing';
import { StorySplitDialog } from './story-split-dialog';

describe('StorySplitDialog', () => {
  let fixture: ComponentFixture<StorySplitDialog>;
  let http: HttpTestingController;
  const completeWith = vi.fn();
  const el = (id: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`[data-testid="${id}"]`);

  beforeEach(async () => {
    completeWith.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        StorySplitDialog,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: {
            completeWith,
            $implicit: { complete: vi.fn() },
            data: { projectId: 5, story: story({ id: 10, name: 'Profile' }) },
          },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StorySplitDialog);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('starts with the story name and an empty part, and sends every name', async () => {
    expect(el('kn-story-split-name-0')?.value).toBe('Profile');
    el('kn-story-split-add-button')!.click();
    await fixture.whenStable();
    for (const [index, name] of [
      [1, 'View'],
      [2, 'Edit'],
    ] as const) {
      const input = el(`kn-story-split-name-${index}`)!;
      input.value = name;
      input.dispatchEvent(new Event('input'));
    }
    el('kn-story-split-submit-button')!.click();
    await fixture.whenStable();
    const request = http.expectOne('/api/v1/projects/5/stories/10/split');
    expect(request.request.body).toEqual({ names: ['Profile', 'View', 'Edit'] });
    request.flush([story()]);
    expect(completeWith).toHaveBeenCalled();
  });

  it('refuses an empty name', async () => {
    el('kn-story-split-submit-button')!.click();
    await fixture.whenStable();
    http.expectNone('/api/v1/projects/5/stories/10/split');
    expect(completeWith).not.toHaveBeenCalled();
  });
});
