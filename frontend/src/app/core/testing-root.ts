// SPDX-License-Identifier: AGPL-3.0-only
import { TestBed } from '@angular/core/testing';
import { TuiRoot } from '@taiga-ui/core';

export function mountPortals(): void {
  const root = TestBed.createComponent(TuiRoot);
  root.detectChanges();
}

export async function settlePortals(): Promise<void> {
  TestBed.tick();
  await Promise.resolve();
  TestBed.tick();
}
