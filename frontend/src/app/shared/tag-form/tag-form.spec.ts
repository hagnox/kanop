// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { tag } from '../../core/backlog/testing';
import { Tag } from '../../model/tag';
import { TagForm } from './tag-form';

describe('TagForm', () => {
  let fixture: ComponentFixture<TagForm>;
  let http: HttpTestingController;
  const query = <T extends HTMLElement = HTMLElement>(testid: string): T | null =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testid}"]`);

  async function render(projectId: number | null, edited: Tag | null = null) {
    await TestBed.configureTestingModule({
      imports: [
        TagForm,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiDialogService, useValue: { open: () => of(true) } },
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(TagForm);
    fixture.componentRef.setInput('projectId', projectId);
    fixture.componentRef.setInput('tag', edited);
    await fixture.whenStable();
  }

  function submit(): void {
    query<HTMLFormElement>('kn-tag-form')!.dispatchEvent(new Event('submit'));
  }

  afterEach(() => http.verify());

  it('refuses an empty name without calling the server', async () => {
    await render(5);
    submit();
    await fixture.whenStable();
    expect(query('kn-tag-form-name-error')!.textContent!.trim()).not.toBe('');
    expect(query('kn-tag-form-archived-switch')).toBeNull();
  });

  it('refuses a name made of spaces like an empty one', async () => {
    await render(5);
    const name = query<HTMLInputElement>('kn-tag-form-name-input')!;
    name.value = '   ';
    name.dispatchEvent(new Event('input'));
    submit();
    await fixture.whenStable();
    expect(query('kn-tag-form-name-error')!.textContent).toContain('validation.required');
  });

  it('keeps what is typed when the same tag comes back from a reload', async () => {
    await render(5, tag({ id: 9 }));
    const name = query<HTMLInputElement>('kn-tag-form-name-input')!;
    name.value = 'Kotlin';
    name.dispatchEvent(new Event('input'));
    fixture.componentRef.setInput('tag', tag({ id: 9 }));
    await fixture.whenStable();
    expect(name.value).toBe('Kotlin');
    fixture.componentRef.setInput('tag', tag({ id: 10, name: 'Talend' }));
    await fixture.whenStable();
    expect(name.value).toBe('Talend');
  });

  it('updates a global tag with the picked colour and archive flag', async () => {
    const saved = vi.fn();
    await render(null, tag({ id: 9, scope: 'GLOBAL', projectId: null }));
    fixture.componentInstance.saved.subscribe(saved);
    query<HTMLInputElement>('kn-tag-form-color-swatch-green')!.click();
    query<HTMLInputElement>('kn-tag-form-archived-switch')!.click();
    await fixture.whenStable();
    submit();
    const request = http.expectOne('/api/v1/admin/tags/9');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({
      name: 'Java',
      color: '#27d285',
      description: null,
      archived: true,
    });
    request.flush(tag({ id: 9, color: '#27d285', archived: true }));
    expect(saved).toHaveBeenCalled();
  });

  it('shows a taken name next to the field', async () => {
    await render(5);
    const name = query<HTMLInputElement>('kn-tag-form-name-input')!;
    name.value = 'Java';
    name.dispatchEvent(new Event('input'));
    submit();
    http
      .expectOne('/api/v1/projects/5/tags')
      .flush({ code: 'TAG_NAME_TAKEN' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(query('kn-tag-form-name-error')!.textContent).toContain('tags.catalog.nameTakenProject');
  });
});
