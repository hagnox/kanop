// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { Subject, of } from 'rxjs';
import { Auth } from '../../../../../core/auth/auth';
import { ProjectContext } from '../../../../../core/project/project-context';
import { DocAttachment } from '../../../../../model/doc';
import { docsProject, provideProjectDocs } from '../../testing';
import { DrawioEditor } from './drawio-editor';

const DIAGRAM: DocAttachment = {
  id: 4,
  pageId: 1,
  kind: 'DRAWIO',
  name: 'diagram-1.drawio.svg',
  contentType: 'image/svg+xml',
  size: 900,
  updatedAt: '2026-11-25T10:00:00Z',
  updatedBy: null,
  contentUrl: '/api/v1/projects/5/docs/attachments/4/content?v=a',
};

describe('DrawioEditor', () => {
  let dialog: Subject<DocAttachment>;
  const open = vi.fn((_component: unknown, _options: { data: unknown }) => dialog);
  const notify = vi.fn((_text: unknown, _options: unknown) => of(undefined));

  function setUp(drawioUrl: string | null, active: boolean): DrawioEditor {
    dialog = new Subject();
    open.mockClear();
    notify.mockClear();
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    TestBed.inject(Auth).config.set({
      registrationEnabled: false,
      pushEnabled: true,
      drawioUrl,
      oidcProviders: [],
      saml2Providers: [],
    });
    TestBed.inject(ProjectContext).project.set(
      docsProject({ apps: [{ id: 'doc-diagrams', active }] }),
    );
    return TestBed.inject(DrawioEditor);
  }

  const request = { target: 5, pageId: 1, attachment: null, name: 'diagram-1.drawio.svg' };

  it('draws only while draw.io is on and the doc-diagrams app is active', () => {
    expect(setUp('https://draw.example/', true).origin()).toBe('https://draw.example');
    TestBed.resetTestingModule();
    expect(setUp('https://draw.example/', false).origin()).toBeNull();
    TestBed.resetTestingModule();
    expect(setUp(null, true).origin()).toBeNull();
  });

  it('opens nothing while diagrams cannot be drawn', () => {
    const editor = setUp('https://draw.example/', false);
    const complete = vi.fn();
    editor.open(request).subscribe({ complete });
    expect(open).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalled();
  });

  it('passes the origin to the dialog and names the saved diagram once it closes', () => {
    const editor = setUp('https://draw.example/', true);
    const saved: DocAttachment[] = [];
    editor.open(request).subscribe((attachment) => saved.push(attachment));
    expect(open.mock.calls[0][1].data).toMatchObject({
      ...request,
      origin: 'https://draw.example',
    });
    dialog.next(DIAGRAM);
    expect(saved).toEqual([DIAGRAM]);
    expect(notify).not.toHaveBeenCalled();
    dialog.complete();
    expect(notify).toHaveBeenCalledWith('docs.drawio.inserted', { appearance: 'positive' });
  });

  it('says nothing when the editor closes without a save', () => {
    const editor = setUp('https://draw.example/', true);
    editor.open({ ...request, attachment: DIAGRAM }).subscribe();
    dialog.complete();
    expect(notify).not.toHaveBeenCalled();
  });
});
