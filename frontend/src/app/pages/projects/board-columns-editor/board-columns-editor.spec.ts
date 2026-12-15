// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { boardColumns } from '../../../core/backlog/testing';
import { BoardColumnsEditor } from './board-columns-editor';

describe('BoardColumnsEditor', () => {
  let fixture: ComponentFixture<BoardColumnsEditor>;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5/board-columns';
  const query = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  async function render(editable: boolean): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [
        BoardColumnsEditor,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        { provide: TuiNotificationService, useValue: { open: () => of(undefined) } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(BoardColumnsEditor);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('board', 'SCRUM');
    fixture.componentRef.setInput('editable', editable);
    await fixture.whenStable();
    http.expectOne(`${base}?board=SCRUM`).flush(boardColumns());
    await fixture.whenStable();
  }

  it('lists the columns and protects the last column of each category', async () => {
    await render(true);
    expect(query('kn-board-columns-SCRUM-TODO')).toBeTruthy();
    const remove = query('kn-board-columns-SCRUM-DONE-delete') as HTMLButtonElement;
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(remove.getAttribute('aria-describedby')!)?.textContent).toBe(
      'settings.columns.keepOne',
    );
    remove.click();
    await fixture.whenStable();
    http.expectNone((req) => req.method === 'DELETE');
  });

  it('keeps blocked moves focusable and says why they are blocked', async () => {
    await render(true);
    const left = query('kn-board-columns-SCRUM-TODO-left') as HTMLButtonElement;
    expect(left.disabled).toBe(false);
    expect(left.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(left.getAttribute('aria-describedby')!)?.textContent).toBe(
      'settings.columns.onlyInCategory',
    );
    left.click();
    await fixture.whenStable();
    http.expectNone((req) => req.method === 'PUT');
  });

  it('adds a column in a category', async () => {
    await render(true);
    const name = query('kn-board-columns-SCRUM-add-name') as HTMLInputElement;
    name.value = 'Test';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    query('kn-board-columns-SCRUM-add-button')!.click();
    const req = http.expectOne(`${base}?board=SCRUM`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ name: 'Test', category: 'IN_PROGRESS', wipLimit: null });
    req.flush({ ...boardColumns()[1], id: 999, name: 'Test' });
    http.expectOne(`${base}?board=SCRUM`).flush(boardColumns());
  });

  it('tells which text a seeded default name is shown as', async () => {
    await render(true);
    expect(query('kn-board-columns-SCRUM-TODO-shown-as')?.textContent).toContain(
      'settings.columns.shownAs',
    );
    const name = query('kn-board-columns-SCRUM-TODO-name') as HTMLInputElement;
    name.value = 'Backlog';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(query('kn-board-columns-SCRUM-TODO-shown-as')).toBeNull();
  });

  it('is read only without the right to configure boards', async () => {
    await render(false);
    expect(query('kn-board-columns-SCRUM-add')).toBeNull();
    expect(query('kn-board-columns-SCRUM-TODO-delete')).toBeNull();
  });

  it('saves every edited column with one Save', async () => {
    await render(true);
    const save = query('kn-board-columns-SCRUM-save') as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    for (const id of ['kn-board-columns-SCRUM-TODO-name', 'kn-board-columns-SCRUM-DONE-name']) {
      const name = query(id) as HTMLInputElement;
      name.value = `${name.value}!`;
      name.dispatchEvent(new Event('input'));
    }
    await fixture.whenStable();
    expect(save.disabled).toBe(false);
    save.click();
    const updates = http.match((req) => req.method === 'PUT' && req.url.startsWith(base));
    expect(updates.length).toBe(2);
    for (const update of updates) {
      update.flush({});
    }
    http.expectOne(`${base}?board=SCRUM`).flush(boardColumns());
  });
});
