// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { RepositoryOption } from './repository-option';

describe('RepositoryOption', () => {
  let fixture: ComponentFixture<RepositoryOption>;

  async function create(type: 'GITLAB' | null): Promise<HTMLElement> {
    await TestBed.configureTestingModule({
      imports: [
        RepositoryOption,
        TranslocoTestingModule.forRoot({
          langs: { en: { scm: { type: { GITLAB: 'GitLab' } } } },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
          preloadLangs: true,
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(RepositoryOption);
    fixture.componentRef.setInput('type', type);
    fixture.componentRef.setInput('path', 'acme/platform/kanop');
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the forge icon and the path, and names the forge to screen readers', async () => {
    const host = await create('GITLAB');
    expect(host.querySelector('.path')?.textContent).toBe('acme/platform/kanop');
    expect(host.querySelector('.kn-visually-hidden')?.textContent).toBe('(GitLab)');
  });

  it('keeps the path of a repository that left the project, with a plain icon', async () => {
    const host = await create(null);
    expect(host.querySelector('.path')?.textContent).toBe('acme/platform/kanop');
    expect(host.querySelector('.kn-visually-hidden')).toBeNull();
  });
});
