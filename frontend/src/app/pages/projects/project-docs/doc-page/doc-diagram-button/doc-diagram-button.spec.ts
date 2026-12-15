// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { Subject } from 'rxjs';
import { Auth } from '../../../../../core/auth/auth';
import { ProjectContext } from '../../../../../core/project/project-context';
import { mountPortals, settlePortals } from '../../../../../core/testing-root';
import { DocAttachment } from '../../../../../model/doc';
import { DocTreeStore } from '../../doc-tree-store';
import { docPage, docsProject, provideProjectDocs } from '../../testing';
import { DocDiagramButton } from './doc-diagram-button';
import { DocDrawioDialogData } from './doc-drawio-dialog/doc-drawio-dialog';

function attachment(id: number, patch: Partial<DocAttachment> = {}): DocAttachment {
  return {
    id,
    pageId: 1,
    kind: 'DRAWIO',
    name: `diagram-${id}.drawio.svg`,
    contentType: 'image/svg+xml',
    size: 900,
    updatedAt: '2026-11-25T10:00:00Z',
    updatedBy: null,
    contentUrl: `/api/v1/projects/5/docs/attachments/${id}/content?v=a`,
    ...patch,
  };
}

describe('DocDiagramButton', () => {
  let fixture: ComponentFixture<DocDiagramButton>;
  let dialog: Subject<DocAttachment>;
  const open = vi.fn((_component: unknown, _options: { data: DocDrawioDialogData }) => dialog);
  const notify = vi.fn((_text: unknown, _options: unknown) => new Subject<void>());
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);

  async function create(
    drawioUrl: string | null,
    attachments: DocAttachment[] = [],
    apps = [{ id: 'doc-diagrams', active: true }],
  ) {
    dialog = new Subject();
    open.mockClear();
    notify.mockClear();
    TestBed.configureTestingModule({
      imports: [
        DocDiagramButton,
        TranslocoTestingModule.forRoot({
          langs: { en: { docs: { drawio: { fileName: 'diagram' } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: DocTreeStore, useValue: { target: () => 5, projectId: () => 5 } },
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
    TestBed.inject(ProjectContext).project.set(docsProject({ apps }));
    fixture = TestBed.createComponent(DocDiagramButton);
    mountPortals();
    fixture.componentRef.setInput('page', docPage({ id: 1 }));
    fixture.componentRef.setInput('attachments', attachments);
    await fixture.whenStable();
  }

  it('is absent while draw.io is off', async () => {
    await create(null);
    expect(el('kn-doc-diagram-button')).toBeNull();
  });

  it('is absent while the doc-diagrams app is disabled in the project', async () => {
    await create('https://draw.example/', [attachment(3)], []);
    expect(el('kn-doc-diagram-button')).toBeNull();
  });

  it('draws a new diagram, inserts its image once and keeps every save in the list', async () => {
    await create('https://draw.example/', [attachment(3, { kind: 'IMAGE', name: 'a.png' })]);
    const inserted: string[] = [];
    fixture.componentInstance.inserted.subscribe((text) => inserted.push(text));
    el<HTMLButtonElement>('kn-doc-diagram-button')!.click();

    expect(open).toHaveBeenCalledTimes(1);
    const options = open.mock.calls[0][1] as unknown as Record<string, unknown>;
    expect(options['appearance']).toBe('fullscreen kn-drawio');
    expect(options['dismissible']).toBe(false);
    expect(options['data']).toEqual({
      target: 5,
      pageId: 1,
      origin: 'https://draw.example',
      attachment: null,
      name: 'diagram-1.drawio.svg',
    });

    dialog.next(attachment(9, { name: 'diagram-1.drawio.svg' }));
    dialog.next(attachment(9, { name: 'diagram-1.drawio.svg', contentUrl: 'x?v=b' }));
    expect(inserted).toEqual([]);
    expect(fixture.componentInstance.attachments().map((a) => [a.id, a.contentUrl])).toEqual([
      [3, '/api/v1/projects/5/docs/attachments/3/content?v=a'],
      [9, 'x?v=b'],
    ]);
    dialog.complete();
    expect(inserted).toEqual(['![diagram-1.drawio.svg](attachment:9)']);
    expect(notify).toHaveBeenCalledWith('docs.drawio.inserted', { appearance: 'positive' });
  });

  it('offers the page diagrams for editing and replaces the edited one without inserting', async () => {
    await create('https://draw.example', [
      attachment(1),
      attachment(2, { name: 'flow.drawio.svg' }),
    ]);
    // Focus needs the button in the document.
    document.body.appendChild(fixture.nativeElement);
    const inserted: string[] = [];
    fixture.componentInstance.inserted.subscribe((text) => inserted.push(text));
    el<HTMLButtonElement>('kn-doc-diagram-button')!.click();
    await fixture.whenStable();
    await settlePortals();
    const edit = document.querySelector<HTMLButtonElement>(
      '[data-testid="kn-doc-diagram-edit-2"]',
    )!;
    expect(edit.textContent).toContain('flow.drawio.svg');
    expect(document.querySelector('[data-testid="kn-doc-diagram-new"]')).not.toBeNull();
    edit.click();

    const data = (open.mock.calls[0][1] as { data: DocDrawioDialogData }).data;
    expect(data.attachment?.id).toBe(2);
    expect(data.name).toBe('flow.drawio.svg');
    dialog.next(attachment(2, { name: 'flow.drawio.svg', size: 1200 }));
    dialog.complete();
    expect(inserted).toEqual([]);
    expect(document.activeElement).toBe(el('kn-doc-diagram-button'));
    expect(fixture.componentInstance.attachments()[1].size).toBe(1200);
    expect(notify).toHaveBeenCalledWith('docs.drawio.updated', { appearance: 'positive' });
  });

  it('names a new diagram after the first free number', async () => {
    await create('https://draw.example', [
      attachment(1),
      attachment(4, { name: 'diagram-3.drawio.svg' }),
    ]);
    el<HTMLButtonElement>('kn-doc-diagram-button')!.click();
    await fixture.whenStable();
    await settlePortals();
    document.querySelector<HTMLButtonElement>('[data-testid="kn-doc-diagram-new"]')!.click();
    expect(open.mock.calls[0][1].data.name).toBe('diagram-4.drawio.svg');
    dialog.complete();
    expect(notify).not.toHaveBeenCalled();
  });
});
