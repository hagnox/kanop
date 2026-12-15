// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AppLogo } from './app-logo';

describe('AppLogo', () => {
  let fixture: ComponentFixture<AppLogo>;
  const el = (testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`[data-testid="${testId}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppLogo],
    }).compileComponents();
    fixture = TestBed.createComponent(AppLogo);
  });

  it('shows the Kanop mark only by default, without the name', async () => {
    await fixture.whenStable();
    expect(el('kn-app-logo-mark')?.querySelectorAll('rect.stem')).toHaveLength(1);
    expect(el('kn-app-logo-mark')?.querySelectorAll('rect.accent')).toHaveLength(2);
    expect(el('kn-app-logo-mark')?.getAttribute('aria-hidden')).toBe('true');
    expect((fixture.nativeElement as HTMLElement).textContent?.trim()).toBe('');
    expect(el('kn-app-logo-image')).toBeNull();
  });

  it('shows the given logo image instead of the default mark', async () => {
    fixture.componentRef.setInput('src', '/brand/logo.svg');
    await fixture.whenStable();
    expect(el('kn-app-logo-image')?.getAttribute('src')).toBe('./brand/logo.svg');
    expect(el('kn-app-logo-image')?.getAttribute('alt')).toBe('');
    expect(el('kn-app-logo-mark')).toBeNull();
  });

  it('is medium by default and large on request', async () => {
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.getAttribute('data-size')).toBe('m');
    fixture.componentRef.setInput('size', 'l');
    await fixture.whenStable();
    expect(host.getAttribute('data-size')).toBe('l');
  });

  it('falls back to the default mark when the image cannot be loaded, until another one is given', async () => {
    fixture.componentRef.setInput('src', '/brand/missing.svg');
    await fixture.whenStable();
    el('kn-app-logo-image')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(el('kn-app-logo-image')).toBeNull();
    expect(el('kn-app-logo-mark')).toBeTruthy();

    fixture.componentRef.setInput('src', '/brand/other.svg');
    await fixture.whenStable();
    expect(el('kn-app-logo-image')?.getAttribute('src')).toBe('./brand/other.svg');
  });
});
