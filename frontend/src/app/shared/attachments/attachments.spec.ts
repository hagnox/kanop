// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { FakeEvents, kanopEvent, provideFakeEvents } from '../../core/events/testing';
import { ATTACHMENT_MAX_BYTES, ItemAttachment } from '../../model/attachment';
import { Attachments } from './attachments';

const LIST = '/api/v1/projects/5/stories/10/attachments';

function attachment(id: number, overrides: Partial<ItemAttachment> = {}): ItemAttachment {
  return {
    id,
    targetType: 'STORY',
    targetId: 10,
    name: `mockup-${id}.pdf`,
    contentType: 'application/pdf',
    size: 2048,
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    createdBy: { id: 3, username: 'ada', firstName: 'Ada', lastName: 'Lovelace' },
    contentUrl: `/api/v1/projects/5/attachments/${id}/content?v=abc`,
    ...overrides,
  };
}

describe('Attachments', () => {
  let fixture: ComponentFixture<Attachments>;
  let http: HttpTestingController;
  let events: FakeEvents;
  let counts: number[];
  let here: number;
  let confirmed: boolean;
  const open = vi.fn((_component: unknown, _options: unknown): Observable<unknown> =>
    of(confirmed),
  );
  const notify = vi.fn((_text: unknown, _options: unknown) => of(undefined));
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);

  beforeEach(() => {
    confirmed = true;
    open.mockClear();
    notify.mockClear();
    events = new FakeEvents();
    TestBed.configureTestingModule({
      imports: [
        Attachments,
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { ATTACHMENT_QUOTA_EXCEEDED: 'Limit reached.' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideFakeEvents(events),
        { provide: TuiDialogService, useValue: { open } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function create(list: ItemAttachment[] = [attachment(7)], writable = true) {
    fixture = TestBed.createComponent(Attachments);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('target', { type: 'STORY', id: 10 });
    fixture.componentRef.setInput('writable', writable);
    counts = [];
    fixture.componentInstance.countChange.subscribe((count) => counts.push(count));
    here = 0;
    fixture.componentInstance.changedHere.subscribe(() => here++);
    fixture.detectChanges();
    expect(el('kn-attachments-loading')).toBeTruthy();
    http.expectOne(LIST).flush(list);
    await fixture.whenStable();
  }

  function choose(file: File) {
    const input = el<HTMLInputElement>('kn-attachments-input')!;
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
  }

  it('lists the files with their author and a download link, and gives the count', async () => {
    await create();
    expect(el('kn-attachment-7')?.textContent).toContain('mockup-7');
    expect(el('kn-attachment-7')?.textContent).toContain('attachments.addedBy');
    const download = el<HTMLAnchorElement>('kn-attachment-download')!;
    expect(download.getAttribute('href')).toContain('/api/v1/projects/5/attachments/7/content');
    expect(download.getAttribute('download')).toBe('mockup-7.pdf');
    expect(counts).toEqual([1]);
  });

  it('says when nothing is attached, with the field for a writer only', async () => {
    await create([]);
    expect(el('kn-attachments-empty')?.textContent).toContain('attachments.emptyWriter');
    expect(el('kn-attachments-input')).toBeTruthy();
  });

  it('lets a reader download but neither add nor delete', async () => {
    await create([attachment(7)], false);
    expect(el('kn-attachment-download')).toBeTruthy();
    expect(el('kn-attachments-input')).toBeNull();
    expect(el('kn-attachment-delete')).toBeNull();
  });

  it('uploads a chosen file and adds it to the list', async () => {
    await create([]);
    choose(new File(['%PDF'], 'spec.pdf', { type: 'application/pdf' }));
    expect(el('kn-attachments-uploading')).toBeTruthy();
    const request = http.expectOne(LIST);
    expect(request.request.method).toBe('POST');
    request.flush(attachment(9, { name: 'spec.pdf' }));
    await fixture.whenStable();
    expect(el('kn-attachments-uploading')).toBeNull();
    expect(el('kn-attachment-9')?.textContent).toContain('spec');
    expect(counts).toEqual([0, 1]);
    expect(here).toBe(1);
    expect(notify).toHaveBeenCalledWith('attachments.added', { appearance: 'positive' });
  });

  it('refuses a file over 4 MB before sending it', async () => {
    await create([]);
    choose(new File([new Uint8Array(ATTACHMENT_MAX_BYTES + 1)], 'big.zip'));
    http.expectNone(LIST);
    expect(el('kn-attachments-upload-error')?.textContent).toContain('attachments.tooLarge');
  });

  it('shows a refusal of the server under the field', async () => {
    await create([]);
    choose(new File(['x'], 'one-more.txt'));
    http
      .expectOne(LIST)
      .flush({ code: 'ATTACHMENT_QUOTA_EXCEEDED' }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();
    expect(el('kn-attachments-upload-error')?.textContent).toContain('Limit reached.');
    expect(notify).not.toHaveBeenCalled();
  });

  it('deletes a file after the confirmation only', async () => {
    await create([attachment(7), attachment(8)]);
    confirmed = false;
    el<HTMLButtonElement>('kn-attachment-delete')!.click();
    http.expectNone('/api/v1/projects/5/attachments/7');

    confirmed = true;
    el<HTMLButtonElement>('kn-attachment-delete')!.click();
    http.expectOne('/api/v1/projects/5/attachments/7').flush(null);
    await fixture.whenStable();
    expect(el('kn-attachment-7')).toBeNull();
    expect(counts).toEqual([2, 1]);
    expect(here).toBe(1);
  });

  it('follows the files other people add and delete on this item only', async () => {
    await create([attachment(7)]);
    events.emit(kanopEvent('attachment.created', { projectId: 5, id: 8, item: attachment(8) }));
    events.emit(
      kanopEvent('attachment.created', {
        projectId: 5,
        id: 20,
        item: attachment(20, { targetType: 'TASK' }),
      }),
    );
    await fixture.whenStable();
    expect(el('kn-attachment-8')).toBeTruthy();
    expect(el('kn-attachment-20')).toBeNull();

    events.emit(kanopEvent('attachment.deleted', { projectId: 5, id: 7 }));
    await fixture.whenStable();
    expect(el('kn-attachment-7')).toBeNull();
    expect(counts).toEqual([1, 2, 1]);
    expect(here).toBe(0);
  });
});
