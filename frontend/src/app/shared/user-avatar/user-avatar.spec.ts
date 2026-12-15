// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTaiga } from '@taiga-ui/core';
import { UserAvatar } from './user-avatar';

describe('UserAvatar', () => {
  let fixture: ComponentFixture<UserAvatar>;
  const avatar = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('span')!;

  async function render(name: string): Promise<void> {
    fixture.componentRef.setInput('name', name);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserAvatar],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(UserAvatar);
  });

  it('shows the initials on a color derived from the name, without picture', async () => {
    await render('Ada Lovelace');
    expect(avatar().getAttribute('data-icon-start')).toBe('AL');
    expect(avatar().classList).toContain('_initials');
    expect(avatar().style.getPropertyValue('--kn-avatar-auto')).not.toBe('');
    expect(avatar().querySelector('img')).toBeNull();
    expect(avatar().getAttribute('aria-hidden')).toBe('true');
  });

  it('gives the same name the same color and another name another one', async () => {
    const color = () => avatar().style.getPropertyValue('--kn-avatar-auto');
    await render('Ada Lovelace');
    const first = color();
    await render('Grace Hopper');
    const other = color();
    await render('Ada Lovelace');
    expect(color()).toBe(first);
    expect(other).not.toBe(first);
  });

  it('shows the picture when given, Taiga falling back to the initials if it fails', async () => {
    fixture.componentRef.setInput('src', '/avatars/ada.png');
    await render('Ada Lovelace');
    expect(avatar().querySelector('img')?.getAttribute('src')).toBe('./avatars/ada.png');
    expect(avatar().getAttribute('data-icon-start')).toBe('AL');
    expect(avatar().classList).not.toContain('_fallback');
    avatar().querySelector('img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    // Taiga hides a failed picture under `_fallback` and shows the initials (`_initials`) again.
    expect(avatar().classList).toContain('_fallback');
    expect(avatar().classList).toContain('_initials');
    expect(avatar().getAttribute('data-icon-start')).toBe('AL');
  });

  it('draws a ring only when a ring colour is given', async () => {
    await render('Ada Lovelace');
    expect(avatar().classList).not.toContain('_outline');
    fixture.componentRef.setInput('ring', 'red');
    await fixture.whenStable();
    expect(avatar().classList).toContain('_outline');
  });

  it('takes the names and the photo from a user, the given name and src winning', async () => {
    fixture.componentRef.setInput('user', {
      username: 'ada',
      firstName: 'Ada',
      lastName: 'Lovelace',
      photoUrl: '/api/v1/users/1/photo?v=1',
    });
    await fixture.whenStable();
    expect(avatar().getAttribute('data-icon-start')).toBe('AL');
    expect(avatar().querySelector('img')?.getAttribute('src')).toBe('./api/v1/users/1/photo?v=1');
    fixture.componentRef.setInput('src', 'blob:preview');
    await render('Grace Hopper');
    expect(avatar().getAttribute('data-icon-start')).toBe('GH');
    expect(avatar().querySelector('img')?.getAttribute('src')).toBe('blob:preview');
  });

  it('shows initials for a user without photo', async () => {
    fixture.componentRef.setInput('user', {
      username: 'ada',
      firstName: 'Ada',
      lastName: 'Lovelace',
      photoUrl: null,
    });
    await fixture.whenStable();
    expect(avatar().querySelector('img')).toBeNull();
    expect(avatar().classList).toContain('_initials');
  });

  it('shows the user icon without user nor name', async () => {
    await fixture.whenStable();
    expect(avatar().classList).not.toContain('_initials');
    expect(avatar().classList).toContain('unknown');
  });

  it('is an image named by its label when one is given', async () => {
    fixture.componentRef.setInput('label', 'Unassigned');
    await fixture.whenStable();
    expect(avatar().getAttribute('role')).toBe('img');
    expect(avatar().getAttribute('aria-label')).toBe('Unassigned');
    expect(avatar().getAttribute('aria-hidden')).toBeNull();
  });
});
