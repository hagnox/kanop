// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { buildTree } from '../../doc-tree-model';
import { SAMPLE_PAGES } from '../../testing';
import { DocTree } from '../doc-tree';

describe('DocTreeItemContent', () => {
  let fixture: ComponentFixture<DocTree>;
  const toggle = (uid: number) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      `[data-testid="kn-doc-tree-toggle-${uid}"]`,
    );

  async function render(expanded: number[]) {
    fixture.componentRef.setInput('pages', SAMPLE_PAGES);
    fixture.componentRef.setInput('tree', buildTree(SAMPLE_PAGES));
    fixture.componentRef.setInput('expanded', new Set(expanded));
    fixture.componentRef.setInput('home', ['/projects', 'KAN', 'docs']);
    fixture.componentRef.setInput('canWrite', false);
    fixture.componentRef.setInput('selectedId', null);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        DocTree,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              docs: {
                tree: {
                  showSubPages: 'Show the sub-pages of {{title}}',
                  hideSubPages: 'Hide the sub-pages of {{title}}',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideRouter([]), provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(DocTree);
  });

  it('names the chevron after its page and says whether the sub-pages are shown', async () => {
    await render([1]);
    expect(toggle(1)?.getAttribute('aria-label')).toBe('Hide the sub-pages of Guide');
    expect(toggle(1)?.getAttribute('aria-expanded')).toBe('true');
    expect(toggle(3)?.getAttribute('aria-label')).toBe('Show the sub-pages of Usage');
    expect(toggle(3)?.getAttribute('aria-expanded')).toBe('false');
  });

  it('gives a chevron only to the pages that have sub-pages', async () => {
    await render([1]);
    expect(toggle(2)).toBeNull();
    expect(toggle(5)).toBeNull();
  });
});
