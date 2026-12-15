// SPDX-License-Identifier: AGPL-3.0-only
import { Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { TUI_FORMAT_ERROR, TUI_SIZE_ERROR } from '@taiga-ui/kit';
import { ChosenFile, chosenFile } from './chosen-file';

describe('chosenFile', () => {
  let control: FormControl<File | null>;
  let chosen: ChosenFile;
  const png = new File(['x'], 'logo.png', { type: 'image/png' });

  beforeEach(() => {
    let next = 0;
    URL.createObjectURL = vi.fn(() => `blob:${++next}`);
    URL.revokeObjectURL = vi.fn();
    control = new FormControl<File | null>(null);
    chosen = runInInjectionContext(TestBed.inject(Injector), () => chosenFile(control));
  });

  it('has nothing until a file is chosen', () => {
    TestBed.tick();
    expect(chosen.file()).toBeNull();
    expect(chosen.preview()).toBeNull();
    expect(chosen.refused()).toBeNull();
  });

  it('previews the chosen file and revokes the previous preview', () => {
    control.setValue(png);
    TestBed.tick();
    expect(chosen.file()).toBe(png);
    expect(chosen.preview()).toBe('blob:1');

    control.setValue(new File(['y'], 'other.png', { type: 'image/png' }));
    TestBed.tick();
    expect(chosen.preview()).toBe('blob:2');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:1');

    control.setValue(null);
    TestBed.tick();
    expect(chosen.preview()).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:2');
  });

  it('says which client check refused the file, and drops it', () => {
    control.setValue(png);
    control.setErrors({ [TUI_FORMAT_ERROR]: {} });
    TestBed.tick();
    expect(chosen.refused()).toBe('type');
    expect(chosen.file()).toBeNull();

    control.setErrors({ [TUI_SIZE_ERROR]: {} });
    expect(chosen.refused()).toBe('size');
  });
});
