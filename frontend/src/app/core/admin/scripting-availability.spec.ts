// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ScriptingAvailability } from './scripting-availability';
import { scriptingStatus } from './testing';

const STATUS = '/api/v1/admin/scripting/status';

describe('ScriptingAvailability', () => {
  let service: ScriptingAvailability;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ScriptingAvailability);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('answers from the scripting status and reads it once', () => {
    const answers: boolean[] = [];
    service.enabled().subscribe((enabled) => answers.push(enabled));
    service.enabled().subscribe((enabled) => answers.push(enabled));
    http.expectOne(STATUS).flush(scriptingStatus({ enabled: false }));
    service.enabled().subscribe((enabled) => answers.push(enabled));
    expect(answers).toEqual([false, false, false]);
  });

  it('says on when the instance has a scripting folder', () => {
    let answer: boolean | undefined;
    service.enabled().subscribe((enabled) => (answer = enabled));
    http.expectOne(STATUS).flush(scriptingStatus());
    expect(answer).toBe(true);
  });

  it('counts a failed read as off and asks again next time', () => {
    let answer: boolean | undefined;
    service.enabled().subscribe((enabled) => (answer = enabled));
    http.expectOne(STATUS).flush({ code: 'UNKNOWN' }, { status: 500, statusText: 'Error' });
    expect(answer).toBe(false);

    service.enabled().subscribe((enabled) => (answer = enabled));
    http.expectOne(STATUS).flush(scriptingStatus());
    expect(answer).toBe(true);
  });
});
