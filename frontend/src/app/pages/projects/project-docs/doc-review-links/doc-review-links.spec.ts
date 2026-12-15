// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { docReview } from '../testing';
import { DocReviewLinks } from './doc-review-links';

describe('DocReviewLinks', () => {
  it('links each merged request to the forge, in a new tab, with its number and title', async () => {
    TestBed.configureTestingModule({
      imports: [
        DocReviewLinks,
        TranslocoTestingModule.forRoot({
          langs: { en: {} },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [provideTaiga()],
    });
    const fixture = TestBed.createComponent(DocReviewLinks);
    fixture.componentRef.setInput('reviews', [
      docReview(),
      docReview({
        id: 8,
        number: 131,
        title: 'Drop the old keys',
        url: 'https://forge.example/131',
      }),
    ]);
    await fixture.whenStable();
    const links = [
      ...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLAnchorElement>(
        '[data-testid="kn-doc-review-link"]',
      ),
    ];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      '#128 Rotate the signing keys',
      '#131 Drop the old keys',
    ]);
    expect(links[1].getAttribute('href')).toBe('https://forge.example/131');
    expect(links[0].target).toBe('_blank');
    expect(links[0].rel).toBe('noopener noreferrer');
  });
});
