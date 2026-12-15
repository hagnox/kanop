// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TRANSLOCO_TRANSPILER, TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { BrandedTranspiler } from './branded-transpiler';
import { Branding, DEFAULT_BRANDING } from './branding';

describe('BrandedTranspiler', () => {
  let transloco: TranslocoService;
  let branding: Branding;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              hint: 'Connect an MCP client to {{ product }}.',
              nested: { note: 'Emails in {{ language }}, as last used in {{ product }}.' },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TRANSLOCO_TRANSPILER, useExisting: BrandedTranspiler },
      ],
    });
    transloco = TestBed.inject(TranslocoService);
    branding = TestBed.inject(Branding);
  });

  it('names Kanop on an instance that is not branded', () => {
    expect(transloco.translate('hint')).toBe('Connect an MCP client to Kanop.');
  });

  it('names the product of the branding, next to the caller parameters', () => {
    branding.set({ ...DEFAULT_BRANDING, productName: 'Acme Boards' });

    expect(transloco.translate('hint')).toBe('Connect an MCP client to Acme Boards.');
    expect(transloco.translate('nested.note', { language: 'French' })).toBe(
      'Emails in French, as last used in Acme Boards.',
    );
  });

  it('lets a parameter passed by the caller win', () => {
    branding.set({ ...DEFAULT_BRANDING, productName: 'Acme Boards' });

    expect(transloco.translate('hint', { product: 'Other' })).toBe(
      'Connect an MCP client to Other.',
    );
  });
});
