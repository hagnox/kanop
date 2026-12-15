// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FormControl } from '@angular/forms';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { tag } from '../../core/backlog/testing';
import { ProjectContext } from '../../core/project/project-context';
import { mountPortals, settlePortals } from '../../core/testing-root';
import { MAX_TAGS, MAX_TAG_LENGTH, TagField, tagsProblem } from './tag-field';

describe('TagField', () => {
  /** `manager`: the user may manage the project's tags. */
  async function render(value: string[], manager = false) {
    await TestBed.configureTestingModule({
      imports: [
        TagField,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTaiga(),
        provideRouter([]),
        {
          provide: ProjectContext,
          useValue: { project: signal({ id: 5, pkey: 'KAN' }), canManageTags: signal(manager) },
        },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(TagField);
    const control = new FormControl<string[]>(value, { nonNullable: true });
    fixture.componentRef.setInput('control', control);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('testId', 'kn-tags');
    await fixture.whenStable();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/projects/5/tags?includeArchived=true')
      .flush([
        tag({ id: 1, name: 'Java', color: '#ff3e33' }),
        tag({ id: 2, name: 'Talend', color: '#27d285' }),
        tag({ id: 3, name: 'Old', color: '#78909c', archived: true }),
      ]);
    await fixture.whenStable();
    return { fixture, control, root: fixture.nativeElement as HTMLElement };
  }

  async function type(fixture: ComponentFixture<TagField>, root: HTMLElement, text: string) {
    const input = root.querySelector<HTMLInputElement>('[data-testid="kn-tags"]')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
  }

  it('shows the chips in their catalogue colour, archived ones crossed out', async () => {
    const { root } = await render(['Java', 'Old']);
    const chips = root.querySelectorAll<HTMLElement>('[data-testid="kn-tags-chip"]');
    expect(chips.length).toBe(2);
    expect(chips[0].style.background).toBe('rgb(255, 62, 51)');
    expect(chips[1].classList).toContain('archived');
  });

  it('adds the only tag a search leaves on Enter, and says so when several match', async () => {
    const { fixture, control, root } = await render(['Java']);
    await type(fixture, root, 'a');
    expect(control.value).toEqual(['Java']);
    const ambiguous = () =>
      (fixture.componentInstance as unknown as { ambiguous(): string | null }).ambiguous();
    expect(ambiguous()).toBe('a');
    await type(fixture, root, 'tal');
    expect(ambiguous()).toBeNull();
    expect(control.value).toEqual(['Java', 'Talend']);
    await type(fixture, root, 'tal');
    expect(control.value).toEqual(['Java', 'Talend']);
    // Old is archived, so it is not an option: "ol" leaves no tag to add.
    await type(fixture, root, 'ol');
    expect(control.value).toEqual(['Java', 'Talend']);
  });

  it('adds a catalogue tag but nothing typed outside it', async () => {
    const { fixture, control, root } = await render(['Java']);
    await type(fixture, root, 'Unknown');
    expect(control.value).toEqual(['Java']);
    await type(fixture, root, 'Old');
    expect(control.value).toEqual(['Java']);
    await type(fixture, root, 'Talend');
    expect(control.value).toEqual(['Java', 'Talend']);
  });

  it('clears text matching no tag when the field loses focus', async () => {
    const { fixture, root } = await render(['Java']);
    const input = root.querySelector<HTMLInputElement>('[data-testid="kn-tags"]')!;
    input.value = 'zzz';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(input.value).toBe('');
  });

  it('reads an old catalogue again when the field gets focus', async () => {
    const { fixture, root } = await render(['Java']);
    vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31_000);
    // A real focus opens the dropdown, which needs tui-root portals this test does not render.
    (fixture.componentInstance as unknown as { reload(): void }).reload();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/projects/5/tags?includeArchived=true')
      .flush([tag({ id: 1, name: 'Java' }), tag({ id: 4, name: 'Kotlin' })]);
    await fixture.whenStable();
    vi.restoreAllMocks();
    await type(fixture, root, 'Kotlin');
    expect(fixture.componentInstance.control().value).toEqual(['Java', 'Kotlin']);
  });

  it('keeps the catalogue spelling of a name typed in another case', async () => {
    const { fixture, control, root } = await render(['Java']);
    await type(fixture, root, 'talend');
    expect(control.value).toEqual(['Java', 'Talend']);
  });

  it('rejects more than 20 tags and tags longer than 50 characters', async () => {
    await TestBed.configureTestingModule({
      imports: [
        TagField,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    const fixture = TestBed.createComponent(TagField);
    const control = new FormControl<string[]>(['Java'], { nonNullable: true });
    fixture.componentRef.setInput('control', control);
    fixture.componentRef.setInput('projectId', 5);
    fixture.componentRef.setInput('testId', 'kn-tags');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(control.valid).toBe(true);
    expect(root.querySelector('[data-testid="kn-tags-error"]')).toBeNull();

    control.setValue(Array.from({ length: MAX_TAGS + 1 }, (_, i) => `t${i}`));
    await fixture.whenStable();
    expect(control.errors).toEqual({ maxTags: true });
    expect(root.querySelector('[data-testid="kn-tags-error"]')).toBeTruthy();

    control.setValue(['x'.repeat(MAX_TAG_LENGTH + 1)]);
    await fixture.whenStable();
    expect(control.errors).toEqual({ maxTagLength: true });
  });

  async function searchWithPortals(manager: boolean, text: string) {
    const { fixture, root } = await render(['Java'], manager);
    mountPortals();
    document.body.appendChild(fixture.nativeElement);
    const input = root.querySelector<HTMLInputElement>('[data-testid="kn-tags"]')!;
    input.focus();
    input.value = text;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await settlePortals();
    await fixture.whenStable();
    // The data list decides it is empty on a timer.
    await new Promise((resolve) => setTimeout(resolve));
    await settlePortals();
    return (testId: string) => document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  }

  it('says where tags are created when none matches, with a link for who manages them', async () => {
    const el = await searchWithPortals(true, 'zzz');
    expect(el('kn-tags-catalog-help')?.textContent).toContain('tags.createdInSettings');
    expect(el('kn-tags-catalog-link')?.getAttribute('href')).toBe('/projects/KAN/settings/tags');
  });

  it('lists the tags whose name holds the typed text, in any case', async () => {
    const el = await searchWithPortals(false, 'TAL');
    const options = [...el('kn-tags-options')!.querySelectorAll('[tuiOption]')].map((option) =>
      option.textContent?.trim(),
    );
    expect(options).toEqual(['Talend']);
  });

  it('gives no link to who cannot manage tags', async () => {
    const el = await searchWithPortals(false, 'zzz');
    expect(el('kn-tags-catalog-help')?.textContent).toContain('tags.createdInSettings');
    expect(el('kn-tags-catalog-link')).toBeNull();
  });

  it('tells which limit a list breaks', () => {
    expect(tagsProblem(null)).toBeNull();
    expect(tagsProblem(['a'.repeat(MAX_TAG_LENGTH)])).toBeNull();
    expect(tagsProblem(['a'.repeat(MAX_TAG_LENGTH + 1)])).toBe('maxTagLength');
    expect(tagsProblem(Array(MAX_TAGS + 1).fill('a'))).toBe('maxTags');
  });
});
