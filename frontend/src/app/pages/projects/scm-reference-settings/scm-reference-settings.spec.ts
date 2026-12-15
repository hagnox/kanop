// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { scmSettings } from '../../../core/scm/testing';
import { ScmSettings } from '../../../model/scm';
import { ScmReferenceSettings } from './scm-reference-settings';

describe('ScmReferenceSettings', () => {
  let fixture: ComponentFixture<ScmReferenceSettings>;
  let http: HttpTestingController;
  let sectionErrors: string[];
  const url = '/api/v1/projects/5/scm/settings';
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);
  const text = (testid: string) => query(testid)?.textContent?.replace(/\s+/g, ' ').trim();

  async function render(editable: boolean, settings: ScmSettings = scmSettings()) {
    await TestBed.configureTestingModule({
      imports: [
        ScmReferenceSettings,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              errors: {
                INVALID_REFERENCE_PATTERN: 'Patterns clash.',
              },
            },
            fr: {},
          },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    sectionErrors = [];
    fixture = TestBed.createComponent(ScmReferenceSettings);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('pkey', 'KAN');
    fixture.componentRef.setInput('editable', editable);
    fixture.componentInstance.sectionError.subscribe((code) => sectionErrors.push(code));
    await fixture.whenStable();
    http.expectOne(url).flush(settings);
    await fixture.whenStable();
  }
  const type = async (testid: string, value: string) => {
    const input = query<HTMLInputElement>(testid)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const submit = async () => {
    query<HTMLFormElement>('kn-scm-reference-form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  };

  afterEach(() => http.verify());

  it('loads the settings and shows live examples with the project key', async () => {
    await render(true);
    expect(query<HTMLInputElement>('kn-scm-reference-prefix-input')!.value).toBe('');
    expect(query<HTMLInputElement>('kn-scm-reference-story-pattern-input')!.value).toBe(
      '{prefix}-{uid}',
    );
    expect(text('kn-scm-reference-story-example')).toContain('KAN-42');
    expect(text('kn-scm-reference-task-example')).toContain('KAN-T42');
  });

  it('updates the examples as the prefix and the patterns change', async () => {
    await render(true);
    await type('kn-scm-reference-prefix-input', 'APP');
    expect(text('kn-scm-reference-story-example')).toContain('APP-42');
    await type('kn-scm-reference-story-pattern-input', 'US{uid}');
    expect(text('kn-scm-reference-story-example')).toContain('US42');
  });

  it('offers the closing keywords as an editable chip field', async () => {
    await render(true);
    const keywords = query<HTMLInputElement>('kn-scm-reference-keywords-input')!;
    expect(keywords.readOnly).toBe(false);
    expect(keywords.placeholder).toContain('scm.reference.keywordsPlaceholder');
  });

  it('saves the typed prefix and keeps the keywords', async () => {
    await render(true);
    await type('kn-scm-reference-prefix-input', ' APP ');
    await submit();
    const request = http.expectOne(url);
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      prefix: 'APP',
      storyPattern: '{prefix}-{uid}',
      taskPattern: '{prefix}-T{uid}',
      closingKeywords: ['fixes', 'closes'],
      branchTemplate: 'feature/{ref}-{slug}',
      commentOnReviews: false,
      releaseTagPattern: 'v{version}',
    });
    request.flush(scmSettings({ prefix: 'APP', effectivePrefix: 'APP' }));
  });

  it('sends a blank prefix as null (the project key)', async () => {
    await render(true, scmSettings({ prefix: 'APP', effectivePrefix: 'APP' }));
    await type('kn-scm-reference-prefix-input', '');
    await submit();
    const request = http.expectOne(url);
    expect(request.request.body.prefix).toBeNull();
    request.flush(scmSettings());
  });

  it('refuses a pattern without {uid} before calling the server', async () => {
    await render(true);
    await type('kn-scm-reference-task-pattern-input', '{prefix}-T');
    await submit();
    http.expectNone(url);
    expect(text('kn-scm-reference-task-error')).toContain('validation.scmPattern');
  });

  it('puts a server pattern clash under the patterns', async () => {
    await render(true);
    await submit();
    http
      .expectOne(url)
      .flush({ code: 'INVALID_REFERENCE_PATTERN' }, { status: 400, statusText: 'x' });
    await fixture.whenStable();
    expect(text('kn-scm-reference-pattern-server-error')).toContain('Patterns clash.');
  });

  it('previews the branch name from the template and the story pattern', async () => {
    await render(true);
    expect(query<HTMLInputElement>('kn-scm-branches-template-input')!.value).toBe(
      'feature/{ref}-{slug}',
    );
    expect(text('kn-scm-branches-example')).toContain('feature/KAN-42-');
    await type('kn-scm-reference-story-pattern-input', 'US{uid}');
    await type('kn-scm-branches-template-input', 'kanop/{ref}');
    expect(text('kn-scm-branches-example')).toContain('kanop/US42');
  });

  it('says while typing which rule the branch template breaks, before any save', async () => {
    await render(true);
    await type('kn-scm-branches-template-input', 'feature/{slug}');
    expect(query('kn-scm-branches-example')).toBeNull();
    expect(text('kn-scm-branches-template-error')).toContain(
      'validation.scmBranchTemplate.reference',
    );
    await type('kn-scm-branches-template-input', '{ref}-{uid}-{uid}');
    expect(text('kn-scm-branches-template-error')).toContain(
      'validation.scmBranchTemplate.duplicate',
    );
    await type('kn-scm-branches-template-input', 'feature/{ref}');
    expect(text('kn-scm-branches-template-error')).toBeFalsy();
    expect(text('kn-scm-branches-example')).toContain('feature/KAN-42');
    await type('kn-scm-branches-template-input', 'feature {ref}');
    await submit();
    http.expectNone(url);
    expect(text('kn-scm-branches-template-error')).toContain(
      'validation.scmBranchTemplate.characters',
    );
  });

  it('names the changed part in the save toast', async () => {
    const toasts: string[] = [];
    await render(true);
    TestBed.inject(TuiNotificationService).open = ((message: string) => {
      toasts.push(message);
      return of(undefined);
    }) as never;
    await type('kn-scm-branches-template-input', 'dev/{uid}');
    await submit();
    http.expectOne(url).flush(scmSettings({ branchTemplate: 'dev/{uid}' }));
    await fixture.whenStable();
    await type('kn-scm-reference-prefix-input', 'APP');
    await submit();
    http.expectOne(url).flush(scmSettings({ prefix: 'APP', effectivePrefix: 'APP' }));
    await fixture.whenStable();
    await submit();
    http.expectOne(url).flush(scmSettings());
    await fixture.whenStable();
    expect(toasts).toEqual([
      'scm.branches.saved',
      'scm.reference.saved',
      'scm.reference.settingsSaved',
    ]);
  });

  it('sends the branch template and the review comment switch', async () => {
    await render(true, scmSettings({ commentOnReviews: false }));
    await type('kn-scm-branches-template-input', ' dev/{uid}-{slug} ');
    query<HTMLInputElement>('kn-scm-branches-comment-switch')!.click();
    await fixture.whenStable();
    await submit();
    const request = http.expectOne(url);
    expect(request.request.body.branchTemplate).toBe('dev/{uid}-{slug}');
    expect(request.request.body.commentOnReviews).toBe(true);
    request.flush(scmSettings({ branchTemplate: 'dev/{uid}-{slug}', commentOnReviews: true }));
    await fixture.whenStable();
    expect(query<HTMLInputElement>('kn-scm-branches-comment-switch')!.checked).toBe(true);
  });

  it('previews and sends the release tag pattern, refusing one without {version}', async () => {
    const toasts: string[] = [];
    await render(true);
    TestBed.inject(TuiNotificationService).open = ((message: string) => {
      toasts.push(message);
      return of(undefined);
    }) as never;
    expect(query<HTMLInputElement>('kn-scm-release-tag-input')!.value).toBe('v{version}');
    expect(text('kn-scm-release-tag-example')).toContain('v1.2.0');
    await type('kn-scm-release-tag-input', 'release-1.2');
    expect(query('kn-scm-release-tag-example')).toBeNull();
    expect(text('kn-scm-release-tag-error')).toContain('validation.scmReleaseTag');
    await submit();
    http.expectNone(url);
    await type('kn-scm-release-tag-input', ' rel/{version} ');
    expect(text('kn-scm-release-tag-example')).toContain('rel/1.2.0');
    await submit();
    const request = http.expectOne(url);
    expect(request.request.body.releaseTagPattern).toBe('rel/{version}');
    request.flush(scmSettings({ releaseTagPattern: 'rel/{version}' }));
    await fixture.whenStable();
    expect(toasts).toEqual(['scm.releaseTags.saved']);
  });

  it('puts a server branch template error under the template until it changes', async () => {
    await render(true);
    await submit();
    http
      .expectOne(url)
      .flush({ code: 'INVALID_BRANCH_TEMPLATE' }, { status: 400, statusText: 'x' });
    await fixture.whenStable();
    expect(text('kn-scm-branches-template-error')).toContain('scm.branches.serverInvalid');
    expect(query('kn-scm-branches-example')).toBeNull();
    await type('kn-scm-branches-template-input', 'feature/{ref}');
    expect(text('kn-scm-branches-template-error')).toBeFalsy();
  });

  it('is read only without edit rights', async () => {
    await render(false);
    expect(query<HTMLInputElement>('kn-scm-reference-prefix-input')!.readOnly).toBe(true);
    expect(query<HTMLInputElement>('kn-scm-reference-keywords-input')!.readOnly).toBe(true);
    expect(query<HTMLInputElement>('kn-scm-branches-template-input')!.readOnly).toBe(true);
    expect(query<HTMLInputElement>('kn-scm-branches-comment-switch')!.disabled).toBe(true);
    expect(query('kn-scm-reference-save-button')).toBeNull();
  });

  it('shows a retry when loading fails', async () => {
    await TestBed.configureTestingModule({
      imports: [
        ScmReferenceSettings,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ScmReferenceSettings);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('pkey', 'KAN');
    await fixture.whenStable();
    http.expectOne(url).flush(null, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(query('kn-scm-reference-error')).toBeTruthy();
    query('kn-scm-reference-retry')!.click();
    http.expectOne(url).flush(scmSettings());
  });
});
