// SPDX-License-Identifier: AGPL-3.0-only
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService } from '@taiga-ui/core';
import { Subject, of, throwError } from 'rxjs';
import { ListedTemplate, TemplateList } from './template-list';

const list = vi.fn();
const remove = vi.fn();

@Component({ template: '' })
class Host {
  readonly projectId = signal(5);
  readonly list = new TemplateList<ListedTemplate>(() => this.projectId(), {
    list,
    delete: remove,
    rowTestId: 'kn-row',
    newTestId: 'kn-new',
    nameTestId: 'kn-name',
    deleteTitle: 'title',
    deleteConfirm: 'confirm',
    deleted: 'deleted',
  });
}

describe('TemplateList', () => {
  const confirm = vi.fn();
  const notify = vi.fn(() => of(undefined));

  async function render() {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: TuiDialogService, useValue: { open: confirm } },
        { provide: TuiNotificationService, useValue: { open: notify } },
      ],
    });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return fixture;
  }

  beforeEach(() => {
    list.mockReset().mockReturnValue(of([{ id: 1, name: 'A' }]));
    remove.mockReset().mockReturnValue(of(undefined));
    confirm.mockReset().mockReturnValue(of(true));
    notify.mockClear();
  });

  it('loads the templates of the project and again when the project changes', async () => {
    const fixture = await render();
    const state = fixture.componentInstance.list;
    expect(list).toHaveBeenCalledWith(5);
    expect(state.templates()).toEqual([{ id: 1, name: 'A' }]);
    expect(state.loading()).toBe(false);
    fixture.componentInstance.projectId.set(6);
    await fixture.whenStable();
    expect(list).toHaveBeenLastCalledWith(6);
  });

  it('reports a failed load', async () => {
    list.mockReturnValue(throwError(() => new Error('down')));
    const fixture = await render();
    expect(fixture.componentInstance.list.failed()).toBe(true);
  });

  it('deletes after confirmation, closes the editor of the deleted template and reloads', async () => {
    const fixture = await render();
    const state = fixture.componentInstance.list;
    const template = state.templates()[0];
    state.open(template);
    expect(state.isEdited(template)).toBe(true);
    list.mockReturnValue(of([]));
    state.remove(template);
    expect(remove).toHaveBeenCalledWith(5, 1);
    expect(state.editing()).toBeNull();
    expect(state.templates()).toEqual([]);
    expect(notify).toHaveBeenCalledWith('deleted', { appearance: 'positive' });
  });

  it('deletes nothing when the confirmation is declined', async () => {
    const fixture = await render();
    const declined = new Subject<boolean>();
    confirm.mockReturnValue(declined);
    fixture.componentInstance.list.remove({ id: 1, name: 'A' });
    declined.next(false);
    expect(remove).not.toHaveBeenCalled();
  });

  it('closes the editor on cancel and after a save, reloading after the save', async () => {
    const fixture = await render();
    const state = fixture.componentInstance.list;
    state.open();
    expect(state.editing()).toEqual({ kind: 'new' });
    state.cancelled();
    expect(state.editing()).toBeNull();
    state.editing.set({ kind: 'new' });
    const loads = list.mock.calls.length;
    state.saved();
    expect(state.editing()).toBeNull();
    expect(list.mock.calls.length).toBe(loads + 1);
  });
});
