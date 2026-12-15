// SPDX-License-Identifier: AGPL-3.0-only
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { SpaceContext, SpaceLoad } from '../space-context';
import { SpaceDocs } from './space-docs';

describe('SpaceDocs', () => {
  let fixture: ComponentFixture<SpaceDocs>;
  const state = signal<SpaceLoad>('loading');
  const context = { state, space: signal(null), open: vi.fn(), reload: vi.fn() };

  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    state.set('loading');
    context.open.mockClear();
    context.reload.mockClear();
    await TestBed.configureTestingModule({
      imports: [
        SpaceDocs,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        provideTaiga(),
        {
          provide: ActivatedRoute,
          useValue: { paramMap: of(convertToParamMap({ spaceKey: 'HB' })) },
        },
      ],
    })
      .overrideComponent(SpaceDocs, {
        set: { providers: [{ provide: SpaceContext, useValue: context }] },
      })
      .compileComponents();
    fixture = TestBed.createComponent(SpaceDocs);
    await fixture.whenStable();
  });

  it('opens the space of the route key while it loads', () => {
    expect(context.open).toHaveBeenCalledWith('HB');
    expect(el('kn-space-loading')).toBeTruthy();
  });

  it('says when the space does not exist or is not shared with the user', async () => {
    state.set('missing');
    await fixture.whenStable();
    expect(el('kn-space-not-found')?.textContent).toContain('errors.DOC_SPACE_NOT_FOUND');
    expect(el('kn-space-back')?.getAttribute('href')).toBe('/spaces');
  });

  it('offers a retry when the space fails to load', async () => {
    state.set('failed');
    await fixture.whenStable();
    el('kn-space-retry-button')!.click();
    expect(context.reload).toHaveBeenCalled();
  });
});
