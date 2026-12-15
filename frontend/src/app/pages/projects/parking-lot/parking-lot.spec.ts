// SPDX-License-Identifier: AGPL-3.0-only
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTaiga } from '@taiga-ui/core';
import { ParkingLotFeature } from '../../../model/report';
import { ParkingLot } from './parking-lot';

function feature(overrides: Partial<ParkingLotFeature>): ParkingLotFeature {
  return {
    featureId: 1,
    uid: 1,
    name: 'Payments',
    color: '#ff7043',
    stories: 4,
    doneStories: 1,
    percent: 25,
    ...overrides,
  };
}

describe('ParkingLot', () => {
  let fixture: ComponentFixture<ParkingLot>;

  const query = (testid: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ParkingLot,
        TranslocoTestingModule.forRoot({
          langs: { en: {}, fr: {} },
          translocoConfig: { availableLangs: ['en', 'fr'], defaultLang: 'en' },
        }),
      ],
      providers: [provideTaiga()],
    }).compileComponents();
    fixture = TestBed.createComponent(ParkingLot);
    fixture.componentRef.setInput('testid', 'lot');
  });

  it('draws one bar per feature, in the feature colour, with its share done', async () => {
    fixture.componentRef.setInput('features', [
      feature({}),
      feature({ featureId: 2, name: 'Search', color: '#0067e8', percent: 100, doneStories: 4 }),
    ]);
    await fixture.whenStable();
    const bars = (fixture.nativeElement as HTMLElement).querySelectorAll('progress');
    expect(bars.length).toBe(2);
    expect((query('lot-bar-0') as HTMLProgressElement).value).toBe(25);
    expect(query('lot-bar-1')?.getAttribute('aria-label')).toBe('Search');
    expect(query('lot-feature-0')?.textContent).toContain('Payments');
    expect((query('lot-bar-1') as HTMLProgressElement).value).toBe(100);
    expect(query('lot-feature-0')?.querySelector('.swatch')?.getAttribute('style')).toContain(
      'background',
    );
  });

  it('says the least advanced features come first', async () => {
    fixture.componentRef.setInput('features', [feature({})]);
    await fixture.whenStable();
    expect(query('lot-order')?.textContent).toContain('reports.parkingLot.order');
  });

  it('explains an empty parking lot with the given text', async () => {
    fixture.componentRef.setInput('features', []);
    fixture.componentRef.setInput('emptyKey', 'reports.parkingLot.emptyRelease');
    await fixture.whenStable();
    expect(query('lot-empty')?.textContent).toContain('reports.parkingLot.emptyRelease');
    expect(query('lot')).toBeNull();
    expect(query('lot-order')).toBeNull();
  });
});
