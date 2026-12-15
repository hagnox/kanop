// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { tag } from '../../../core/backlog/testing';
import { AdminTags } from './admin-tags';

describe('AdminTags', () => {
  it('manages the global tags of the instance', async () => {
    await TestBed.configureTestingModule({
      imports: [
        AdminTags,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        provideTaiga(),
      ],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AdminTags);
    await fixture.whenStable();
    http
      .expectOne('/api/v1/admin/tags?includeArchived=true')
      .flush([tag({ id: 9, scope: 'GLOBAL', projectId: null })]);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="kn-tag-9-edit"]')).toBeTruthy();
    http.verify();
  });
});
