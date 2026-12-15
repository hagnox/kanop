// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService } from '@taiga-ui/core';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { Project } from '../../model/project';
import { SampleProject } from './sample-project';

describe('SampleProject', () => {
  let service: SampleProject;
  let http: HttpTestingController;
  const notify = vi.fn((..._args: unknown[]) => of(undefined));

  beforeEach(() => {
    notify.mockClear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              projects: { sample: { failed: 'Sample failed' } },
              errors: { PROJECT_CREATION_DISABLED: 'Admins only', UNKNOWN: 'Unknown' },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    service = TestBed.inject(SampleProject);
    http = TestBed.inject(HttpTestingController);
  });

  it('gives the created project', () => {
    const created: Project[] = [];
    service.create().subscribe((project) => created.push(project));
    http.expectOne('/api/v1/projects/sample').flush({ id: 4, pkey: 'PETALICE' });
    expect(created).toEqual([{ id: 4, pkey: 'PETALICE' }]);
    expect(notify).not.toHaveBeenCalled();
  });

  it('shows a refusal and completes without a project', () => {
    const created: Project[] = [];
    let completed = false;
    service
      .create()
      .subscribe({ next: (p) => created.push(p), complete: () => (completed = true) });
    http
      .expectOne('/api/v1/projects/sample')
      .flush({ code: 'PROJECT_CREATION_DISABLED' }, { status: 403, statusText: 'Forbidden' });
    expect(created).toEqual([]);
    expect(completed).toBe(true);
    expect(notify).toHaveBeenCalledWith(
      'Admins only',
      expect.objectContaining({ label: 'Sample failed' }),
    );
  });
});
