// SPDX-License-Identifier: AGPL-3.0-only
import { HttpClient, HttpParams } from '@angular/common/http';
import { Service, inject, signal } from '@angular/core';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { AuthConfig, LoginResponse, ProfileUpdate, RegisterRequest, User } from '../../model/user';

@Service()
export class Auth {
  private readonly http = inject(HttpClient);

  readonly me = signal<User | null>(null);
  readonly config = signal<AuthConfig | null>(null);
  private loaded = false;
  private configRequested = false;

  loadMe(): Observable<User | null> {
    return this.http.get<User>('/api/v1/me').pipe(
      catchError(() => of(null)),
      tap((user) => {
        this.me.set(user);
        this.loaded = true;
      }),
    );
  }

  ensureLoaded(): Observable<User | null> {
    return this.loaded ? of(this.me()) : this.loadMe();
  }

  loadConfig(): Observable<AuthConfig> {
    return this.http
      .get<AuthConfig>('/api/v1/auth/config')
      .pipe(tap((config) => this.config.set(config)));
  }

  /** Reads the public configuration if nothing has yet, and again after a failed read. */
  ensureConfig(): void {
    if (this.config() || this.configRequested) {
      return;
    }
    this.configRequested = true;
    this.loadConfig().subscribe({ error: () => (this.configRequested = false) });
  }

  login(username: string, password: string): Observable<LoginResponse> {
    const body = new HttpParams().set('username', username).set('password', password);
    return this.http
      .post<LoginResponse>('/api/v1/auth/login', body, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      })
      .pipe(switchMap((response) => this.loadMe().pipe(map(() => response))));
  }

  logout(): Observable<void> {
    return this.http.post<void>('/api/v1/auth/logout', null).pipe(tap(() => this.clear()));
  }

  /** The answer is the same whether or not the e-mail already has an account. */
  register(request: RegisterRequest): Observable<void> {
    return this.http.post<void>('/api/v1/auth/register', request);
  }

  /** Activates the self-registered account of the link mailed at registration. */
  confirmRegistration(token: string): Observable<void> {
    return this.http.post<void>('/api/v1/auth/registration/confirm', { token });
  }

  /** The answer is the same for every address; only an account waiting for its activation gets a new link. */
  resendVerification(email: string): Observable<void> {
    return this.http.post<void>('/api/v1/auth/registration/resend', { email });
  }

  requestPasswordReset(email: string): Observable<void> {
    return this.http.post<void>('/api/v1/auth/password-reset/request', { email });
  }

  confirmPasswordReset(token: string, newPassword: string): Observable<void> {
    return this.http.post<void>('/api/v1/auth/password-reset/confirm', { token, newPassword });
  }

  updateProfile(profile: ProfileUpdate): Observable<User> {
    return this.http.put<User>('/api/v1/me', profile).pipe(tap((user) => this.me.set(user)));
  }

  /** Mails the link of the pending e-mail change again (three links an hour at most). */
  resendEmailChange(): Observable<void> {
    return this.http.post<void>('/api/v1/me/email-change/resend', null);
  }

  cancelEmailChange(): Observable<void> {
    return this.http.delete<void>('/api/v1/me/email-change').pipe(
      tap(() => {
        const user = this.me();
        if (user) {
          this.me.set({ ...user, pendingEmail: null });
        }
      }),
    );
  }

  /** Applies the address of the link mailed for an e-mail change; works without being signed in. */
  confirmEmailChange(token: string): Observable<void> {
    return this.http.post<void>('/api/v1/auth/email-change/confirm', { token });
  }

  /** The server checks the type from the bytes and re-encodes the image; `me` gets the new photo URL. */
  uploadPhoto(file: Blob): Observable<User> {
    const body = new FormData();
    body.append('file', file);
    return this.http.put<User>('/api/v1/me/photo', body).pipe(tap((user) => this.me.set(user)));
  }

  deletePhoto(): Observable<void> {
    return this.http.delete<void>('/api/v1/me/photo').pipe(
      tap(() => {
        const user = this.me();
        if (user) {
          this.me.set({ ...user, photoUrl: null });
        }
      }),
    );
  }

  /** Revokes the user's personal access tokens (backend rule); the session stays open. */
  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.put<void>('/api/v1/me/password', { currentPassword, newPassword });
  }

  clear(): void {
    this.me.set(null);
    this.loaded = true;
  }
}
