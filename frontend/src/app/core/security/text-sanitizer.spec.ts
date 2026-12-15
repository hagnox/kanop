// SPDX-License-Identifier: AGPL-3.0-only
import { Sanitizer, SecurityContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { provideTextSanitizer } from './text-sanitizer';

describe('TextSanitizer', () => {
  let sanitizer: Sanitizer;
  let dom: DomSanitizer;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTextSanitizer()] });
    sanitizer = TestBed.inject(Sanitizer);
    dom = TestBed.inject(DomSanitizer);
  });

  it('turns a plain string in the HTML context into text', () => {
    expect(sanitizer.sanitize(SecurityContext.HTML, `R1 <b>x</b> & "a" 'b'`)).toBe(
      'R1 &lt;b&gt;x&lt;/b&gt; &amp; &quot;a&quot; &#39;b&#39;',
    );
  });

  it('keeps HTML marked as trusted', () => {
    expect(sanitizer.sanitize(SecurityContext.HTML, dom.bypassSecurityTrustHtml('<b>x</b>'))).toBe(
      '<b>x</b>',
    );
  });

  it('leaves the other contexts to Angular', () => {
    expect(sanitizer.sanitize(SecurityContext.URL, 'javascript:alert(1)')).toBe(
      'unsafe:javascript:alert(1)',
    );
  });
});
