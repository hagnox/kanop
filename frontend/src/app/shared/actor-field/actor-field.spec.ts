// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { mountPortals, settlePortals } from '../../core/testing-root';
import { ActorField, focusAtEnd } from './actor-field';

describe('ActorField', () => {
  let fixture: ComponentFixture<ActorField>;
  let http: HttpTestingController;
  let actors: FormControl<number[]>;
  let description: FormControl<string>;

  async function render(readOnly = false) {
    await TestBed.configureTestingModule({
      imports: [
        ActorField,
        TranslocoTestingModule.forRoot({
          langs: { en: { actors: { asA: { sentence: 'As {{name}}, I want ' } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    actors = new FormControl<number[]>([], { nonNullable: true });
    description = new FormControl('', { nonNullable: true });
    fixture = TestBed.createComponent(ActorField);
    fixture.componentRef.setInput('control', actors);
    fixture.componentRef.setInput('description', description);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('readOnly', readOnly);
    fixture.componentRef.setInput('testId', 'kn-actors');
    await fixture.whenStable();
  }

  async function answerActors(): Promise<void> {
    http.expectOne('/api/v1/projects/5/actors').flush([
      { id: 3, uid: 1, name: 'Customer', storyCount: 0 },
      { id: 4, uid: 2, name: 'Admin', storyCount: 0 },
    ]);
    await settlePortals();
  }

  /** The field lives in the fixture, the menu in the Taiga portal. */
  const query = (testid: string): HTMLElement | null => {
    const selector = `[data-testid="${testid}"]`;
    return (
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(selector) ??
      document.querySelector<HTMLElement>(selector)
    );
  };

  async function writeAs(id: number): Promise<void> {
    query('kn-actors-as-a')!.click();
    await settlePortals();
    await answerActors();
    query(`kn-actors-as-a-${id}`)!.click();
    await settlePortals();
  }

  afterEach(() => http.verify());

  it('starts an empty description with the sentence and links the actor', async () => {
    await render();
    mountPortals();
    await writeAs(3);
    expect(description.value).toBe('As Customer, I want ');
    expect(actors.value).toEqual([3]);
    expect(actors.dirty).toBe(true);
  });

  it('writes on a new line after a description and links an actor once', async () => {
    await render();
    mountPortals();
    description.setValue('Some context  ');
    actors.setValue([3]);
    await settlePortals();
    await answerActors();
    query('kn-actors-as-a')!.click();
    await settlePortals();
    expect(query('kn-actors-as-a-3-linked')).not.toBeNull();
    expect(query('kn-actors-as-a-4-linked')).toBeNull();
    query('kn-actors-as-a-3')!.click();
    await settlePortals();
    expect(description.value).toBe('Some context\nAs Customer, I want ');
    expect(actors.value).toEqual([3]);
  });

  it('tells the page once it wrote into the description, so the caret goes there', async () => {
    await render();
    mountPortals();
    let written = 0;
    fixture.componentInstance.written.subscribe(() => written++);
    await writeAs(4);
    expect(written).toBe(1);
  });

  it('links no more actors than a story may name', async () => {
    await render();
    mountPortals();
    const full = Array.from({ length: 20 }, (_, i) => 100 + i);
    actors.setValue(full);
    await settlePortals();
    await answerActors();
    query('kn-actors-as-a')!.click();
    await settlePortals();
    query('kn-actors-as-a-4')!.click();
    await settlePortals();
    expect(description.value).toBe('As Admin, I want ');
    expect(actors.value).toEqual(full);
  });

  it('loads nothing for a story without actors until asked', async () => {
    await render();
    http.expectNone('/api/v1/projects/5/actors');
  });

  it('offers no helper when the story is read only', async () => {
    await render(true);
    expect(query('kn-actors-as-a')).toBeNull();
  });
});

describe('focusAtEnd', () => {
  it('puts the caret after the text', () => {
    const area = document.createElement('textarea');
    document.body.append(area);
    area.value = 'As Customer, I want ';
    focusAtEnd(area);
    expect(document.activeElement).toBe(area);
    expect(area.selectionStart).toBe(area.value.length);
    area.remove();
  });
});
