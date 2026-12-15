// SPDX-License-Identifier: AGPL-3.0-only
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ScmApi } from './scm-api';

describe('ScmApi', () => {
  let api: ScmApi;
  let http: HttpTestingController;
  const base = '/api/v1/projects/5/scm';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ScmApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const expectCall = (method: string, url: string, body?: unknown) => {
    const req = http.expectOne(url);
    expect(req.request.method).toBe(method);
    if (body !== undefined) {
      expect(req.request.body).toEqual(body);
    }
    req.flush(null);
  };

  it('manages connections', () => {
    api.connections(5).subscribe();
    expectCall('GET', `${base}/connections`);

    const create = {
      type: 'GITLAB' as const,
      name: 'GL',
      baseUrl: null,
      apiCredential: null,
      webhookSecret: 'whsec_0123456789abcdef',
    };
    api.createConnection(5, create).subscribe();
    expectCall('POST', `${base}/connections`, create);

    const update = { name: 'GL', baseUrl: null, apiCredential: '', webhookSecret: null };
    api.updateConnection(5, 3, update).subscribe();
    expectCall('PUT', `${base}/connections/3`, update);

    api.deleteConnection(5, 3).subscribe();
    expectCall('DELETE', `${base}/connections/3`);
  });

  it('links and unlinks repositories', () => {
    api.repositories(5).subscribe();
    expectCall('GET', `${base}/repositories`);

    api.linkRepository(5, { connectionId: 3, fullPath: 'acme/kanop' }).subscribe();
    expectCall('POST', `${base}/repositories`, { connectionId: 3, fullPath: 'acme/kanop' });

    api.unlinkRepository(5, 8).subscribe();
    expectCall('DELETE', `${base}/repositories/8`);
  });

  it('turns the issue sync of a repository on and off', () => {
    api.startIssueSync(5, 8).subscribe();
    expectCall('PUT', `${base}/repositories/8/issue-sync`, null);

    api.stopIssueSync(5, 8).subscribe();
    expectCall('DELETE', `${base}/repositories/8/issue-sync`);
  });

  it('reads and writes the reference settings', () => {
    api.settings(5).subscribe();
    expectCall('GET', `${base}/settings`);

    const request = {
      prefix: null,
      storyPattern: '{prefix}-{uid}',
      taskPattern: '{prefix}-T{uid}',
      closingKeywords: ['fixes'],
      branchTemplate: 'feature/{ref}-{slug}',
      commentOnReviews: true,
      releaseTagPattern: 'v{version}',
    };
    api.updateSettings(5, request).subscribe();
    expectCall('PUT', `${base}/settings`, request);
  });

  it('reads the release tags of the project or of one release', () => {
    api.releaseTags(5).subscribe();
    expectCall('GET', `${base}/release-tags`);

    api.releaseTags(5, 3).subscribe();
    expectCall('GET', `${base}/release-tags?releaseId=3`);
  });

  it('reads the rules and updates only the given ones', () => {
    api.rules(5).subscribe();
    expectCall('GET', `${base}/rules`);

    api.updateRules(5, { closeTasksOnMerge: true }).subscribe();
    expectCall('PUT', `${base}/rules`, { closeTasksOnMerge: true });
  });

  it('reads the development links of a story and of a task', () => {
    api.storyDevLinks(5, 10).subscribe();
    expectCall('GET', `${base}/stories/10/dev-links`);

    api.taskDevLinks(5, 21).subscribe();
    expectCall('GET', `${base}/tasks/21/dev-links`);
  });

  it('creates the branches of a story under the story path', () => {
    api.createStoryBranches(5, 10).subscribe();
    expectCall('POST', '/api/v1/projects/5/stories/10/scm/branches', {});

    api.createStoryBranches(5, 10, { repositoryIds: [8] }).subscribe();
    expectCall('POST', '/api/v1/projects/5/stories/10/scm/branches', { repositoryIds: [8] });
  });
});
