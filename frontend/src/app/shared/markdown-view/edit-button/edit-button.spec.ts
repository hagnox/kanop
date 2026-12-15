// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTaiga } from '@taiga-ui/core';
import { MarkdownEditButton } from './edit-button';

describe('MarkdownEditButton', () => {
  let fixture: ComponentFixture<MarkdownEditButton>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MarkdownEditButton],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(MarkdownEditButton);
    fixture.componentRef.setInput('label', 'Edit Setup');
    fixture.componentRef.setInput('testId', 'kn-markdown-section-edit-setup');
    await fixture.whenStable();
  });

  it('is named after the part it edits and tells when it is clicked', () => {
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(button.getAttribute('aria-label')).toBe('Edit Setup');
    expect(button.dataset['testid']).toBe('kn-markdown-section-edit-setup');
    const edit = vi.fn();
    fixture.componentInstance.edit.subscribe(edit);
    button.click();
    expect(edit).toHaveBeenCalledOnce();
  });

  it('stays in reach but does nothing while blocked, saying why', async () => {
    fixture.componentRef.setInput('blocked', 'Setup is open');
    await fixture.whenStable();
    const button = (fixture.nativeElement as HTMLElement).querySelector('button')!;
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.disabled).toBe(false);
    const edit = vi.fn();
    fixture.componentInstance.edit.subscribe(edit);
    button.click();
    expect(edit).not.toHaveBeenCalled();

    fixture.componentRef.setInput('blocked', null);
    await fixture.whenStable();
    expect(button.getAttribute('aria-disabled')).toBeNull();
    button.click();
    expect(edit).toHaveBeenCalledOnce();
  });
});
