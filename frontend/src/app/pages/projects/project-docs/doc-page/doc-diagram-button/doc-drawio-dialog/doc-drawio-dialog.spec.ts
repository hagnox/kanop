// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TUI_DARK_MODE, TuiDialogService, provideTaiga } from '@taiga-ui/core';
import { POLYMORPHEUS_CONTEXT } from '@taiga-ui/polymorpheus';
import { Observable, of } from 'rxjs';
import { DocAttachment } from '../../../../../../model/doc';
import { DRAWIO_START_TIMEOUT_MS, DocDrawioDialog, DocDrawioDialogData } from './doc-drawio-dialog';
import { signal } from '@angular/core';

const ORIGIN = 'https://draw.example';
const ATTACHMENTS = '/api/v1/projects/5/docs/pages/2/attachments';
const XML = '<mxfile host="embed"><diagram id="a">x</diagram></mxfile>';
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" content="${XML.replace(/</g, '&lt;').replace(/"/g, '&quot;')}"><rect/></svg>`;
const EXPORT = `data:image/svg+xml;base64,${btoa(SVG)}`;

function diagram(id: number, patch: Partial<DocAttachment> = {}): DocAttachment {
  return {
    id,
    pageId: 2,
    kind: 'DRAWIO',
    name: `flow-${id}.drawio.svg`,
    contentType: 'image/svg+xml',
    size: 900,
    updatedAt: '2026-11-25T10:00:00Z',
    updatedBy: null,
    contentUrl: `/api/v1/projects/5/docs/attachments/${id}/content?v=v${id}`,
    ...patch,
  };
}

describe('DocDrawioDialog', () => {
  let fixture: ComponentFixture<DocDrawioDialog>;
  let http: HttpTestingController;
  let confirmed: boolean;
  let posted: unknown[];
  const next = vi.fn();
  const complete = vi.fn();
  const open = vi.fn((_component: unknown, _options: unknown): Observable<unknown> =>
    of(confirmed),
  );

  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const frame = () => el<HTMLIFrameElement>('kn-drawio-frame')!.contentWindow!;

  function setUp(attachment: DocAttachment | null, dark = false) {
    confirmed = true;
    posted = [];
    next.mockClear();
    complete.mockClear();
    open.mockClear();
    const data: DocDrawioDialogData = {
      target: 5,
      pageId: 2,
      origin: ORIGIN,
      attachment,
      name: 'diagram-1.drawio.svg',
    };
    TestBed.configureTestingModule({
      imports: [
        DocDrawioDialog,
        TranslocoTestingModule.forRoot({
          langs: { fr: { errors: { DOC_QUOTA_EXCEEDED: 'Quota.' } } },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TUI_DARK_MODE, useValue: signal(dark) },
        { provide: TuiDialogService, useValue: { open } },
        {
          provide: POLYMORPHEUS_CONTEXT,
          useValue: { data, id: 'dlg', $implicit: { next, complete } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DocDrawioDialog);
    fixture.detectChanges();
  }

  function listen() {
    vi.spyOn(frame(), 'postMessage').mockImplementation((message: unknown) => {
      posted.push(JSON.parse(message as string));
    });
  }

  function send(data: unknown, { origin = ORIGIN, source = frame() as Window | null } = {}) {
    window.dispatchEvent(
      new MessageEvent('message', {
        data: typeof data === 'string' ? data : JSON.stringify(data),
        origin,
        source,
      }),
    );
    fixture.detectChanges();
  }

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  it('opens draw.io in embed mode, in the language and theme of Kanop', () => {
    setUp(null, true);
    const src = new URL(el<HTMLIFrameElement>('kn-drawio-frame')!.src);
    expect(src.origin).toBe(ORIGIN);
    expect(src.searchParams.get('embed')).toBe('1');
    expect(src.searchParams.get('proto')).toBe('json');
    expect(src.searchParams.get('lang')).toBe('fr');
    expect(src.searchParams.get('dark')).toBe('1');
    expect(el<HTMLIFrameElement>('kn-drawio-frame')!.getAttribute('sandbox')).not.toContain(
      'allow-top-navigation',
    );
    expect(el('kn-drawio-bar')?.textContent).toContain('docs.drawio.dialogTitle');
  });

  it('ignores messages from another origin or another window', () => {
    setUp(null);
    listen();
    send({ event: 'init' }, { origin: 'https://evil.example' });
    send({ event: 'init' }, { source: window });
    send({ event: 'init' }, { source: null });
    send({ event: 'save', xml: '', exit: true }, { origin: 'https://evil.example' });
    send({ event: 'export', data: EXPORT }, { source: window });
    expect(posted).toEqual([]);
    http.expectNone(ATTACHMENTS);
    expect(next).not.toHaveBeenCalled();
  });

  it('draws a new diagram, adds it as a DRAWIO attachment, then replaces it on the next save', async () => {
    setUp(null);
    listen();
    send({ event: 'init' });
    expect(posted).toEqual([
      { action: 'load', xml: '', autosave: 1, title: 'diagram-1.drawio.svg' },
    ]);

    send({ event: 'autosave', xml: XML });
    send({ event: 'save', xml: XML });
    expect(posted[1]).toEqual({ action: 'export', format: 'xmlsvg', spinKey: 'saving' });
    expect(el('kn-drawio-status')?.textContent).toContain('docs.drawio.saving');

    send({ event: 'export', data: EXPORT, format: 'xmlsvg' });
    const add = http.expectOne(ATTACHMENTS);
    expect(add.request.method).toBe('POST');
    const body = add.request.body as FormData;
    expect(body.get('kind')).toBe('DRAWIO');
    const file = body.get('file') as File;
    expect(file.name).toBe('diagram-1.drawio.svg');
    expect(await file.text()).toBe(SVG);
    add.flush(diagram(9, { name: 'diagram-1.drawio.svg' }));
    fixture.detectChanges();
    expect(next).toHaveBeenCalledWith(diagram(9, { name: 'diagram-1.drawio.svg' }));
    expect(complete).not.toHaveBeenCalled();
    expect(posted[2]).toEqual({ action: 'status', message: 'docs.drawio.saved', modified: false });

    send({ event: 'save', xml: XML });
    send({ event: 'export', data: EXPORT });
    const replace = http.expectOne('/api/v1/projects/5/docs/attachments/9/content');
    expect(replace.request.method).toBe('PUT');
    replace.flush(diagram(9, { name: 'diagram-1.drawio.svg', contentUrl: 'x?v=2' }));
    expect(next).toHaveBeenCalledTimes(2);

    el<HTMLButtonElement>('kn-drawio-close')!.click();
    expect(open).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalled();
  });

  it('loads a stored diagram into draw.io and replaces it on Save and exit', () => {
    setUp(diagram(4));
    expect(el('kn-drawio-reading')).not.toBeNull();
    expect(el('kn-drawio-frame')).toBeNull();
    http.expectOne(diagram(4).contentUrl).flush(SVG);
    fixture.detectChanges();
    listen();
    send({ event: 'init' });
    expect(posted[0]).toEqual({
      action: 'load',
      xml: XML,
      autosave: 1,
      title: 'flow-4.drawio.svg',
    });

    send({ event: 'save', xml: XML, exit: true });
    send({ event: 'export', data: EXPORT });
    http.expectOne('/api/v1/projects/5/docs/attachments/4/content').flush(diagram(4));
    expect(next).toHaveBeenCalledWith(diagram(4));
    expect(complete).toHaveBeenCalled();
  });

  it('says when a stored file holds no drawing', () => {
    setUp(diagram(4));
    http.expectOne(diagram(4).contentUrl).flush('<svg xmlns="http://www.w3.org/2000/svg"/>');
    fixture.detectChanges();
    expect(el('kn-drawio-unreadable')?.textContent).toContain('docs.drawio.unreadable');
    expect(el('kn-drawio-frame')).toBeNull();
  });

  it('keeps the editor open with the error when the save is refused or the export is not an SVG', () => {
    setUp(null);
    listen();
    send({ event: 'init' });
    send({ event: 'save', xml: XML, exit: true });
    send({ event: 'export', data: 'data:image/png;base64,iVBORw0KGgo=' });
    http.expectNone(ATTACHMENTS);
    expect(el('kn-drawio-error')?.textContent).toContain('docs.drawio.exportFailed');

    send({ event: 'save', xml: XML, exit: true });
    send({ event: 'export', data: EXPORT });
    http
      .expectOne(ATTACHMENTS)
      .flush({ code: 'DOC_QUOTA_EXCEEDED', message: 'x' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(el('kn-drawio-error')?.textContent).toContain('Quota.');
    expect(posted.at(-1)).toEqual({ action: 'status', message: 'Quota.', modified: true });
    expect(next).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
  });

  it('ignores an export nobody asked for', () => {
    setUp(null);
    listen();
    send({ event: 'export', data: EXPORT });
    http.expectNone(ATTACHMENTS);
  });

  it('asks before closing over unsaved changes', () => {
    setUp(null);
    listen();
    send({ event: 'init' });
    send({ event: 'autosave', xml: XML });
    confirmed = false;
    el<HTMLButtonElement>('kn-drawio-close')!.click();
    expect(open).toHaveBeenCalledTimes(1);
    expect(complete).not.toHaveBeenCalled();

    confirmed = true;
    send({ event: 'exit', modified: true });
    expect(open).toHaveBeenCalledTimes(2);
    expect(complete).toHaveBeenCalled();
  });

  it('takes the focus leaving the frame back to the bar instead of the page body', () => {
    setUp(null);
    document.body.appendChild(fixture.nativeElement);
    el('kn-drawio-focus-end')!.focus();
    expect(document.activeElement).toBe(el('kn-drawio-close'));
    fixture.nativeElement.remove();
  });

  it('closes on Escape outside the frame, asking first over unsaved changes', () => {
    setUp(null);
    listen();
    send({ event: 'init' });
    const escape = () =>
      el('kn-drawio-close')!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    send({ event: 'autosave', xml: XML });
    confirmed = false;
    escape();
    expect(open).toHaveBeenCalledTimes(1);
    expect(complete).not.toHaveBeenCalled();
    confirmed = true;
    escape();
    expect(complete).toHaveBeenCalled();
  });

  it('closes at once on draw.io Exit without changes', () => {
    setUp(null);
    listen();
    send({ event: 'init' });
    send({ event: 'exit', modified: false });
    expect(open).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalled();
  });

  it('says draw.io may be unreachable when it never answers', () => {
    vi.useFakeTimers();
    setUp(null);
    vi.advanceTimersByTime(DRAWIO_START_TIMEOUT_MS);
    fixture.detectChanges();
    expect(el('kn-drawio-unreachable')?.textContent).toContain('docs.drawio.unreachable');
    listen();
    send({ event: 'init' });
    expect(el('kn-drawio-unreachable')).toBeNull();
  });
});
