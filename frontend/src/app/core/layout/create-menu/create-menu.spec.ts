// SPDX-License-Identifier: AGPL-3.0-only
import { DestroyRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { mountPortals, settlePortals } from '../../testing-root';
import { CreateActions } from '../create-actions/create-actions';
import { CreateMenu } from './create-menu';

describe('CreateMenu', () => {
  let fixture: ComponentFixture<CreateMenu>;
  const el = (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        CreateMenu,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(CreateMenu);
    mountPortals();
    document.body.appendChild(fixture.nativeElement);
  });

  afterEach(() => (fixture.nativeElement as HTMLElement).remove());

  it('is hidden while nothing can be created', async () => {
    await fixture.whenStable();
    expect(el('kn-shell-create-button')).toBeNull();
  });

  it('lists the available actions and runs the chosen one', async () => {
    const run = vi.fn();
    TestBed.inject(CreateActions).register(
      [
        {
          id: 'story',
          label: 'shell.create.story',
          icon: '@tui.file-plus',
          available: signal(true),
          run,
        },
        {
          id: 'task',
          label: 'shell.create.task',
          icon: '@tui.square-plus',
          available: signal(false),
          run: vi.fn(),
        },
      ],
      TestBed.inject(DestroyRef),
    );
    await fixture.whenStable();
    el('kn-shell-create-button')!.click();
    await settlePortals();
    expect(el('kn-shell-create-task')).toBeNull();
    el('kn-shell-create-story')!.click();
    expect(run).toHaveBeenCalledTimes(1);
  });
});
