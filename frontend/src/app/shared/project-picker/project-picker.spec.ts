// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { ProjectSummary } from '../../model/project';
import { ProjectPicker } from './project-picker';

function project(id: number, name: string, pkey: string): ProjectSummary {
  return { id, name, pkey } as ProjectSummary;
}

describe('ProjectPicker', () => {
  let fixture: ComponentFixture<ProjectPicker>;
  let control: FormControl<number[]>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ProjectPicker] }).compileComponents();
    fixture = TestBed.createComponent(ProjectPicker);
    control = new FormControl<number[]>([], { nonNullable: true });
    fixture.componentRef.setInput('control', control);
    fixture.componentRef.setInput('projects', [
      project(2, 'Kanop', 'KAN'),
      project(5, 'Docs', 'DOC'),
    ]);
    fixture.componentRef.setInput('label', 'Projects');
    fixture.componentRef.setInput('allText', 'Every project');
    fixture.componentRef.setInput('noneText', 'No project');
    fixture.componentRef.setInput('unknownText', (id: number) => `Project #${id}`);
    fixture.componentRef.setInput('testId', 'kn-picker');
    await fixture.whenStable();
  });

  const input = () =>
    fixture.nativeElement.querySelector('[data-testid="kn-picker-input"]') as HTMLInputElement;
  const component = () =>
    fixture.componentInstance as unknown as {
      projectLabel: () => (id: number) => string;
      projectIds: () => number[];
    };

  it('names a project with its key, and one missing from the list by the unknown text', () => {
    expect(component().projectIds()).toEqual([2, 5]);
    expect(component().projectLabel()(2)).toBe('KAN · Kanop');
    expect(component().projectLabel()(99)).toBe('Project #99');
  });

  it('shows the all text only while nothing is chosen', async () => {
    expect(input().placeholder).toBe('Every project');
    control.setValue([2]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(input().placeholder).toBe('');
  });

  it('disables an unavailable project unless it is already chosen', () => {
    fixture.componentRef.setInput('unavailable', (id: number) => (id === 5 ? 'Elsewhere' : null));
    const picker = fixture.componentInstance as unknown as {
      optionDisabled: (id: number) => boolean;
    };
    expect(picker.optionDisabled(2)).toBe(false);
    expect(picker.optionDisabled(5)).toBe(true);
    control.setValue([5]);
    expect(picker.optionDisabled(5)).toBe(false);
  });
});
