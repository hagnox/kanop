// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TuiDialogService, TuiNotificationService, provideTaiga } from '@taiga-ui/core';
import { of } from 'rxjs';
import { Auth } from '../../../core/auth/auth';
import { User } from '../../../model/user';
import { PHOTO_MAX_BYTES, ProfilePhoto } from './profile-photo';

describe('ProfilePhoto', () => {
  let fixture: ComponentFixture<ProfilePhoto>;
  let http: HttpTestingController;
  let auth: Auth;
  const ada: User = {
    id: 1,
    username: 'ada',
    email: 'ada@x.io',
    firstName: 'Ada',
    lastName: 'Lovelace',
    admin: false,
    passwordSet: true,
    photoUrl: null,
  };
  const el = <T extends HTMLElement = HTMLElement>(testId: string) =>
    (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${testId}"]`);
  const previewImage = () => el('kn-profile-photo-preview')?.querySelector('img') ?? null;
  const errorText = () => el('kn-profile-photo-error')?.textContent?.trim() ?? '';

  async function choose(file: File): Promise<void> {
    fixture.componentInstance['control'].setValue(file);
    await fixture.whenStable();
  }

  beforeEach(async () => {
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
    await TestBed.configureTestingModule({
      imports: [
        ProfilePhoto,
        TranslocoTestingModule.forRoot({
          langs: { en: { errors: { UNSUPPORTED_PHOTO_TYPE: 'Not an image' } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTaiga()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(Auth);
    vi.spyOn(TestBed.inject(TuiNotificationService), 'open').mockReturnValue(of(undefined));
    fixture = TestBed.createComponent(ProfilePhoto);
  });

  afterEach(() => http.verify());

  it('shows the initials and no remove action without photo', async () => {
    auth.me.set(ada);
    await fixture.whenStable();
    expect(previewImage()).toBeNull();
    expect(el('kn-profile-photo-preview')?.querySelector('[data-icon-start="AL"]')).toBeTruthy();
    expect(el('kn-profile-photo-remove-button')).toBeNull();
    expect(el('kn-profile-photo-save-button')).toBeNull();
  });

  it('shows the current photo with a remove action', async () => {
    auth.me.set({ ...ada, photoUrl: '/api/v1/users/1/photo?v=abc' });
    await fixture.whenStable();
    expect(previewImage()?.getAttribute('src')).toBe('./api/v1/users/1/photo?v=abc');
    expect(el('kn-profile-photo-remove-button')).toBeTruthy();
  });

  it('previews a chosen image, uploads it and shows the saved photo', async () => {
    auth.me.set(ada);
    await fixture.whenStable();
    await choose(new File(['png'], 'me.png', { type: 'image/png' }));
    expect(previewImage()?.getAttribute('src')).toBe('blob:preview');
    el<HTMLButtonElement>('kn-profile-photo-save-button')!.click();
    const req = http.expectOne('/api/v1/me/photo');
    expect(req.request.method).toBe('PUT');
    expect((req.request.body as FormData).get('file')).toBeInstanceOf(File);
    req.flush({ ...ada, photoUrl: '/api/v1/users/1/photo?v=new' });
    await fixture.whenStable();
    expect(auth.me()?.photoUrl).toBe('/api/v1/users/1/photo?v=new');
    expect(previewImage()?.getAttribute('src')).toBe('./api/v1/users/1/photo?v=new');
    expect(el('kn-profile-photo-save-button')).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
    expect(TestBed.inject(TuiNotificationService).open).toHaveBeenCalledWith(
      'profile.photo.saved',
      { appearance: 'positive' },
    );
  });

  it('cancels a chosen image', async () => {
    auth.me.set(ada);
    await fixture.whenStable();
    await choose(new File(['png'], 'me.png', { type: 'image/png' }));
    el<HTMLButtonElement>('kn-profile-photo-cancel-button')!.click();
    await fixture.whenStable();
    expect(previewImage()).toBeNull();
    expect(el('kn-profile-photo-save-button')).toBeNull();
  });

  it('refuses another type before calling the server', async () => {
    auth.me.set(ada);
    await fixture.whenStable();
    await choose(new File(['<svg/>'], 'me.svg', { type: 'image/svg+xml' }));
    expect(errorText()).toBe('profile.photo.errors.type');
    expect(el('kn-profile-photo-save-button')).toBeNull();
    expect(previewImage()).toBeNull();
  });

  it('refuses a file over the size limit before calling the server', async () => {
    auth.me.set(ada);
    await fixture.whenStable();
    await choose(new File([new Uint8Array(PHOTO_MAX_BYTES + 1)], 'me.png', { type: 'image/png' }));
    expect(errorText()).toBe('profile.photo.errors.size');
    expect(el('kn-profile-photo-save-button')).toBeNull();
  });

  it('shows the server refusal under the field', async () => {
    auth.me.set(ada);
    await fixture.whenStable();
    await choose(new File(['fake'], 'me.png', { type: 'image/png' }));
    el<HTMLButtonElement>('kn-profile-photo-save-button')!.click();
    http
      .expectOne('/api/v1/me/photo')
      .flush({ code: 'UNSUPPORTED_PHOTO_TYPE' }, { status: 415, statusText: 'Unsupported' });
    await fixture.whenStable();
    expect(errorText()).toBe('Not an image');
    expect(auth.me()?.photoUrl).toBeNull();
    expect(TestBed.inject(TuiNotificationService).open).not.toHaveBeenCalled();
  });

  it('removes the photo after confirmation and goes back to the initials', async () => {
    vi.spyOn(TestBed.inject(TuiDialogService), 'open').mockReturnValue(of(true));
    auth.me.set({ ...ada, photoUrl: '/api/v1/users/1/photo?v=abc' });
    await fixture.whenStable();
    el<HTMLButtonElement>('kn-profile-photo-remove-button')!.click();
    const req = http.expectOne('/api/v1/me/photo');
    expect(req.request.method).toBe('DELETE');
    req.flush(null);
    await fixture.whenStable();
    expect(auth.me()?.photoUrl).toBeNull();
    expect(previewImage()).toBeNull();
    expect(el('kn-profile-photo-remove-button')).toBeNull();
  });
});
