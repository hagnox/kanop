// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { Auth } from '../../../../../core/auth/auth';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../../../../core/events/testing';
import { ProjectContext } from '../../../../../core/project/project-context';
import { DOC_ATTACHMENT_MAX_BYTES, DocAttachment } from '../../../../../model/doc';
import { DocTreeStore } from '../../doc-tree-store';
import { docPage, docsProject, provideProjectDocs } from '../../testing';
import {
  DocPageAttachments,
  attachmentMarkdown,
  attachmentUrls,
  drawingIds,
} from './doc-page-attachments';

const PAGES = '/api/v1/projects/5/docs/pages';
const LIST = `${PAGES}/2/attachments`;
const BOB = { id: 3, username: 'bob', firstName: 'Bob', lastName: 'Martin' };

function attachment(id: number, patch: Partial<DocAttachment> = {}): DocAttachment {
  return {
    id,
    pageId: 2,
    kind: 'IMAGE',
    name: `shot-${id}.png`,
    contentType: 'image/png',
    size: 2048,
    updatedAt: '2026-11-24T10:00:00Z',
    updatedBy: BOB,
    contentUrl: `/api/v1/projects/5/docs/attachments/${id}/content?v=abc${id}`,
    ...patch,
  };
}

describe('attachmentMarkdown', () => {
  it('writes an image of the attachment, its name as the label', () => {
    expect(attachmentMarkdown({ id: 12, name: 'plan.png' })).toBe('![plan.png](attachment:12)');
  });

  it('escapes the brackets and backslashes of the name', () => {
    expect(attachmentMarkdown({ id: 3, name: 'a]b[c\\d.png' })).toBe(
      '![a\\]b\\[c\\\\d.png](attachment:3)',
    );
  });
});

describe('attachmentUrls', () => {
  it('takes the listed URL, with its version, under the document base', () => {
    const url = attachmentUrls([attachment(7)]);
    expect(url(7)).toBe('./api/v1/projects/5/docs/attachments/7/content?v=abc7');
  });

  it('gives no URL to an attachment not listed, so that only its label shows', () => {
    expect(attachmentUrls([attachment(7)])(9)).toBe('');
  });
});

describe('drawingIds', () => {
  it('keeps the ids of the draw.io diagrams', () => {
    expect(drawingIds([attachment(7), attachment(8, { kind: 'DRAWIO' })])).toEqual(new Set([8]));
  });
});

describe('DocPageAttachments', () => {
  let fixture: ComponentFixture<DocPageAttachments>;
  let http: HttpTestingController;
  let events: FakeEvents;
  let confirmed: boolean;
  const open = vi.fn((_component: unknown, _options: unknown): Observable<unknown> =>
    of(confirmed),
  );
  const notify = vi.fn((_text: unknown, _options: unknown) => of(undefined));
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const all = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${testId}"]`);

  beforeEach(() => {
    confirmed = true;
    open.mockClear();
    notify.mockClear();
    events = new FakeEvents();
    TestBed.configureTestingModule({
      imports: [
        DocPageAttachments,
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { DOC_ATTACHMENT_TYPE: 'Wrong type.' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideProjectDocs(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideFakeEvents(events),
        { provide: DocTreeStore, useValue: { target: () => 5, projectId: () => 5 } },
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    drawio(true);
  });

  /** draw.io on and the doc-diagrams app active, or not. */
  function drawio(on: boolean) {
    TestBed.inject(Auth).config.set({
      registrationEnabled: false,
      pushEnabled: true,
      drawioUrl: on ? 'https://draw.example' : null,
      oidcProviders: [],
      saml2Providers: [],
    });
    TestBed.inject(ProjectContext).project.set(
      docsProject({ apps: [{ id: 'doc-diagrams', active: on }] }),
    );
  }

  afterEach(() => http.verify());

  async function create(
    { writable = true, editing = false } = {},
    list: DocAttachment[] = [
      attachment(7),
      attachment(8, { kind: 'DRAWIO', name: 'flow.drawio.svg', contentType: 'image/svg+xml' }),
    ],
  ) {
    fixture = TestBed.createComponent(DocPageAttachments);
    fixture.componentRef.setInput('page', docPage({ id: 2 }));
    fixture.componentRef.setInput('writable', writable);
    fixture.componentRef.setInput('editing', editing);
    fixture.detectChanges();
    http.expectOne(LIST).flush(list);
    await fixture.whenStable();
  }

  function choose(file: File) {
    const input = el<HTMLInputElement>('kn-doc-attachments-input')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
  }

  it('lists the attachments of the page with their kind and last change', async () => {
    await create();
    expect(el('kn-doc-attachments-count')?.textContent).toContain('docs.attachments.countOther');
    expect(el('kn-doc-attachment-7')?.textContent).toContain('shot-7');
    expect(el('kn-doc-attachment-8')?.textContent).toContain('docs.attachments.diagram');
    const date = el('kn-doc-attachment-7')!.querySelector('time')!;
    expect(date.getAttribute('datetime')).toBe('2026-11-24T10:00:00Z');
    expect(date.getAttribute('tabindex')).toBe('0');
    expect(fixture.componentInstance.attachments().map((a) => a.id)).toEqual([7, 8]);
    const link = el<HTMLAnchorElement>('kn-doc-attachment-open-link')!;
    expect(link.getAttribute('href')).toBe('./api/v1/projects/5/docs/attachments/7/content?v=abc7');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('writes sizes in the units of the texts, with a decorative thumbnail', async () => {
    await create();
    expect(el('kn-doc-attachment-7')?.textContent).toContain('2 KB');
    const thumbnail = el('kn-doc-attachment-7')?.querySelector('img.thumbnail');
    expect(thumbnail?.getAttribute('alt')).toBe('');
    expect(thumbnail?.getAttribute('src')).toContain('/attachments/7/content');
  });

  it('offers insert only while editing, and emits the Markdown of the attachment', async () => {
    await create();
    expect(el('kn-doc-attachment-insert-button')).toBeNull();
    fixture.componentRef.setInput('editing', true);
    fixture.detectChanges();
    const inserted: string[] = [];
    fixture.componentInstance.inserted.subscribe((markdown) => inserted.push(markdown));
    el<HTMLButtonElement>('kn-doc-attachment-insert-button')!.click();
    expect(inserted).toEqual(['![shot-7.png](attachment:7)']);
  });

  it('edits a diagram in draw.io from its row, keeps each save and gives the focus back', async () => {
    await create();
    expect(all('kn-doc-attachment-edit-button')).toHaveLength(1);
    const button = el('kn-doc-attachment-8')!.querySelector<HTMLButtonElement>(
      '[data-testid="kn-doc-attachment-edit-button"]',
    )!;
    const saved = attachment(8, { kind: 'DRAWIO', name: 'flow.drawio.svg', size: 4096 });
    open.mockReturnValueOnce(of(saved));
    button.click();
    const [, options] = open.mock.calls.at(-1)! as [unknown, { data: Record<string, unknown> }];
    expect(options.data).toMatchObject({
      target: 5,
      pageId: 2,
      origin: 'https://draw.example',
      name: 'flow.drawio.svg',
    });
    expect(fixture.componentInstance.attachments()[1].size).toBe(4096);
    expect(document.activeElement).toBe(button);
    expect(notify).toHaveBeenCalledWith('docs.drawio.updated', { appearance: 'positive' });
  });

  it('offers no diagram edit while diagrams cannot be drawn', async () => {
    drawio(false);
    await create();
    expect(el('kn-doc-attachment-8')).not.toBeNull();
    expect(el('kn-doc-attachment-edit-button')).toBeNull();
  });

  it('shows no write action to a reader', async () => {
    await create({ writable: false, editing: true });
    expect(el('kn-doc-attachments-input')).toBeNull();
    expect(el('kn-doc-attachment-delete-button')).toBeNull();
    expect(el('kn-doc-attachment-insert-button')).toBeNull();
    expect(el('kn-doc-attachment-edit-button')).toBeNull();
    expect(all('kn-doc-attachment-open-link')).toHaveLength(2);
  });

  it('says when there is no attachment, differently to writers and readers', async () => {
    await create({ writable: false }, []);
    expect(el('kn-doc-attachments-empty')?.textContent).toContain('docs.attachments.emptyReader');
  });

  it('shows a retry when the list cannot be read', async () => {
    fixture = TestBed.createComponent(DocPageAttachments);
    fixture.componentRef.setInput('page', docPage({ id: 2 }));
    fixture.detectChanges();
    http.expectOne(LIST).flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el('kn-doc-attachments-error')).toBeTruthy();
    el<HTMLButtonElement>('kn-doc-attachments-retry-button')!.click();
    http.expectOne(LIST).flush([attachment(7)]);
    await fixture.whenStable();
    expect(el('kn-doc-attachment-7')).toBeTruthy();
  });

  it('uploads a chosen PNG as an image and lists it', async () => {
    await create({}, []);
    choose(new File([new Uint8Array([137, 80, 78, 71])], 'new.png', { type: 'image/png' }));
    expect(el('kn-doc-attachments-uploading')).toBeTruthy();
    const request = http.expectOne(LIST);
    expect(request.request.method).toBe('POST');
    const body = request.request.body as FormData;
    expect(body.get('kind')).toBe('IMAGE');
    expect((body.get('file') as File).name).toBe('new.png');
    request.flush(attachment(9, { name: 'new.png' }));
    await fixture.whenStable();
    expect(el('kn-doc-attachments-uploading')).toBeNull();
    expect(el('kn-doc-attachment-9')).toBeTruthy();
    expect(notify).toHaveBeenCalledWith('docs.attachments.added', { appearance: 'positive' });
  });

  it('refuses another type or a too large file without a request', async () => {
    await create({}, []);
    choose(new File(['x'], 'notes.txt', { type: 'text/plain' }));
    expect(el('kn-doc-attachments-upload-error')?.textContent).toContain(
      'docs.attachments.refused.type',
    );
    choose(
      new File([new Uint8Array(DOC_ATTACHMENT_MAX_BYTES + 1)], 'big.png', { type: 'image/png' }),
    );
    expect(el('kn-doc-attachments-upload-error')?.textContent).toContain(
      'docs.attachments.refused.size',
    );
  });

  it('shows the server refusal of a file under the field', async () => {
    await create({}, []);
    choose(new File(['x'], 'fake.png', { type: 'image/png' }));
    http
      .expectOne(LIST)
      .flush({ code: 'DOC_ATTACHMENT_TYPE' }, { status: 415, statusText: 'Unsupported' });
    await fixture.whenStable();
    expect(el('kn-doc-attachments-upload-error')?.textContent).toContain('Wrong type.');
    expect(notify).not.toHaveBeenCalled();
  });

  it('deletes an attachment after confirmation and moves the focus to the next one', async () => {
    await create();
    el<HTMLButtonElement>('kn-doc-attachment-delete-button')!.click();
    expect(open).toHaveBeenCalledTimes(1);
    const request = http.expectOne('/api/v1/projects/5/docs/attachments/7');
    expect(request.request.method).toBe('DELETE');
    request.flush(null);
    await fixture.whenStable();
    expect(el('kn-doc-attachment-7')).toBeNull();
    fixture.detectChanges();
    expect(document.activeElement).toBe(
      el('kn-doc-attachment-8')!.querySelector('[data-testid="kn-doc-attachment-open-link"]'),
    );
    expect(notify).toHaveBeenCalledWith('docs.attachments.deleted', { appearance: 'positive' });
  });

  it('keeps the attachment when the deletion is not confirmed', async () => {
    confirmed = false;
    await create();
    el<HTMLButtonElement>('kn-doc-attachment-delete-button')!.click();
    http.expectNone('/api/v1/projects/5/docs/attachments/7');
    expect(el('kn-doc-attachment-7')).toBeTruthy();
  });

  it('follows the attachments of the page live, ignoring other pages', async () => {
    await create();
    events.emit(
      kanopEvent('docAttachment.created', { projectId: 5, id: 10, item: attachment(10) }),
    );
    events.emit(
      kanopEvent('docAttachment.created', {
        projectId: 5,
        id: 11,
        item: attachment(11, { pageId: 3 }),
      }),
    );
    events.emit(kanopEvent('docAttachment.deleted', { projectId: 5, id: 7 }));
    fixture.detectChanges();
    expect(fixture.componentInstance.attachments().map((a) => a.id)).toEqual([8, 10]);
  });
});
