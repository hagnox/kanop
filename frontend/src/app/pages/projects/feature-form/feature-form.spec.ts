// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { feature, release } from '../../../core/backlog/testing';
import { FeatureForm, featureFormGroup } from './feature-form';

describe('FeatureForm', () => {
  async function render(editable: boolean, values = feature({ name: 'Auth', notes: null })) {
    await TestBed.configureTestingModule({
      imports: [
        FeatureForm,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(FeatureForm);
    fixture.componentRef.setInput('form', featureFormGroup(values));
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('feature', values);
    fixture.componentRef.setInput('editable', editable);
    fixture.componentRef.setInput('prefix', 'kn-x');
    await fixture.whenStable();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/projects/5/releases')
      .flush([release({ id: 8, name: 'R1' })]);
    await fixture.whenStable();
    const el = (id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
        `[data-testid="kn-x-${id}"]`,
      );
    return { fixture, el };
  }

  it('prefixes the field ids and fills them from the feature', async () => {
    const { el } = await render(true);
    expect(el('form')?.id).toBe('kn-x-form');
    expect(el('name-input')?.value).toBe('Auth');
    expect(el('color-other')).toBeTruthy();
    expect(el('notes-input')).toBeTruthy();
  });

  it('is read only with a color swatch and hides empty texts for readers', async () => {
    const { el } = await render(false);
    expect(el('name-input')?.readOnly).toBe(true);
    expect(el('color-swatch')).toBeTruthy();
    expect(el('color-other')).toBeNull();
    expect(el('notes-input')).toBeNull();
  });

  it('shows the name taken error', async () => {
    const { fixture, el } = await render(true);
    fixture.componentRef.setInput('nameTaken', true);
    await fixture.whenStable();
    expect(el('name-error')?.textContent).toContain('errors.FEATURE_NAME_TAKEN');
  });
});
