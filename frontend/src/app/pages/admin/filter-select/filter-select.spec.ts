// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { FilterSelect } from './filter-select';

describe('FilterSelect', () => {
  let fixture: ComponentFixture<FilterSelect<string>>;
  type Internals = {
    items(): string[];
    stringify(): (item: string) => string;
    select(item: string | null): void;
  };
  const internals = () => fixture.componentInstance as unknown as Internals;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        FilterSelect,
        TranslocoTestingModule.forRoot({
          langs: { en: { admin: { all: 'All', scripting: { kind: { HOOK: 'Hook' } } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(FilterSelect<string>);
    fixture.componentRef.setInput('label', 'admin.scripting.columns.kind');
    fixture.componentRef.setInput('options', ['HOOK', 'ENDPOINT']);
    fixture.componentRef.setInput('optionKeyPrefix', 'admin.scripting.kind.');
    fixture.componentRef.setInput('testId', 'kn-test-filter');
    await fixture.whenStable();
  });

  it('offers "All" before the options and translates them', () => {
    expect(internals().items()).toEqual(['', 'HOOK', 'ENDPOINT']);
    expect(internals().stringify()('')).toBe('All');
    expect(internals().stringify()('HOOK')).toBe('Hook');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="kn-test-filter"]'),
    ).toBeTruthy();
  });

  it('maps "All" back to a null value', () => {
    internals().select('HOOK');
    expect(fixture.componentInstance.value()).toBe('HOOK');
    internals().select('');
    expect(fixture.componentInstance.value()).toBeNull();
  });
});
