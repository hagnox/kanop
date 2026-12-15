// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { TeamVelocity } from './team-velocity';

describe('TeamVelocity', () => {
  let fixture: ComponentFixture<TeamVelocity>;
  const text = () => (fixture.nativeElement as HTMLElement).textContent?.trim();

  async function render(velocity: number | null) {
    await TestBed.configureTestingModule({
      imports: [
        TeamVelocity,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              teams: {
                editor: { velocityValue: '{{ value }} points', noVelocity: 'No closed sprint yet' },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(TeamVelocity);
    fixture.componentRef.setInput('velocity', velocity);
    await fixture.whenStable();
  }

  it('shows the velocity in points', async () => {
    await render(12.5);
    expect(text()).toBe('12.5 points');
  });

  it('shows a zero velocity as a value, not as missing', async () => {
    await render(0);
    expect(text()).toBe('0 points');
  });

  it('says there is no closed sprint yet without velocity', async () => {
    await render(null);
    expect(text()).toBe('No closed sprint yet');
  });
});
