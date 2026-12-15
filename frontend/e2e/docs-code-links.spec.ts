// SPDX-License-Identifier: AGPL-3.0-only
import { Page } from '@playwright/test';
import { expect, openAs, test, TestProject, uniq } from './fixtures';
import { enterWriteMode } from './doc-modes';

/**
 * Pages linked to code (DOC.22). Reviews come from merged requests the forge reports, and setting a
 * link needs the doc-code-links app: the backend suite covers both (doc-code-links.feature).
 * Here the link, the reviews and the app state are answered in the browser, so the screens are
 * checked on their own.
 */

interface DocPage {
  id: number;
  uid: number;
  reference: string;
  title: string;
}

interface Review {
  id: number;
  number: number;
  title: string;
  url: string;
  mergedAt: string;
  flaggedAt: string;
}

interface Link {
  pageId: number;
  repositoryId: number | null;
  repositoryPath: string | null;
  repositoryWebUrl: string | null;
  paths: string[];
  toReview: boolean;
  reviews: Review[];
  updatedAt: string | null;
  updatedBy: null;
}

const REPOSITORY = {
  id: 41,
  connectionId: 4,
  connectionName: 'GitHub',
  type: 'GITHUB',
  fullPath: 'acme/kanop',
  externalId: null,
  defaultBranch: 'main',
  webUrl: 'https://github.example.test/acme/kanop',
  createdAt: '2026-11-01T08:00:00Z',
  issueSync: null,
};

const REVIEW: Review = {
  id: 7,
  number: 128,
  title: 'Rotate the signing keys',
  url: 'https://github.example.test/acme/kanop/pull/128',
  mergedAt: '2026-12-02T10:00:00Z',
  flaggedAt: '2026-12-02T10:01:00Z',
};

function unlinked(pageId: number): Link {
  return {
    pageId,
    repositoryId: null,
    repositoryPath: null,
    repositoryWebUrl: null,
    paths: [],
    toReview: false,
    reviews: [],
    updatedAt: null,
    updatedBy: null,
  };
}

function linked(pageId: number, reviews: Review[] = []): Link {
  return {
    ...unlinked(pageId),
    repositoryId: REPOSITORY.id,
    repositoryPath: REPOSITORY.fullPath,
    repositoryWebUrl: REPOSITORY.webUrl,
    paths: ['src/auth/**'],
    toReview: reviews.length > 0,
    reviews,
  };
}

/** Answers the code link of one page, the reviews list and the app state; records what is sent. */
async function fakeCodeLinks(page: Page, project: TestProject, doc: DocPage, start: Link) {
  const state = { link: start, sent: [] as unknown[] };
  const docs = `/api/v1/projects/${project.id}/docs`;
  // The project page loads its project by the key of the URL, other screens by its id.
  await page.route(
    (url) => new RegExp(`/api/v1/projects/(${project.id}|${project.pkey})$`).test(url.pathname),
    async (route) => {
      const response = await route.fetch();
      const loaded = await response.json();
      const apps = (loaded.apps ?? []).filter((app: { id: string }) => app.id !== 'doc-code-links');
      await route.fulfill({
        response,
        json: { ...loaded, apps: [...apps, { id: 'doc-code-links', active: true }] },
      });
    },
  );
  await page.route(`**/api/v1/projects/${project.id}/scm/repositories`, (route) =>
    route.fulfill({ json: [REPOSITORY] }),
  );
  await page.route(`**${docs}/pages/${doc.id}/code-link`, async (route) => {
    const method = route.request().method();
    if (method === 'PUT') {
      const body = route.request().postDataJSON() as { repositoryId: number; paths: string[] };
      state.sent.push(body);
      state.link = { ...linked(doc.id), paths: body.paths };
    } else if (method === 'DELETE') {
      state.link = unlinked(doc.id);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: state.link });
  });
  await page.route(`**${docs}/pages/${doc.id}/reviewed`, (route) => {
    state.link = { ...state.link, toReview: false, reviews: [] };
    return route.fulfill({ json: state.link });
  });
  await page.route(`**${docs}/reviews`, (route) =>
    route.fulfill({
      json: state.link.toReview
        ? [
            {
              pageId: doc.id,
              uid: doc.uid,
              reference: doc.reference,
              title: doc.title,
              repositoryId: REPOSITORY.id,
              repositoryPath: REPOSITORY.fullPath,
              repositoryWebUrl: REPOSITORY.webUrl,
              reviews: state.link.reviews,
            },
          ]
        : [],
    }),
  );
  return state;
}

const pages = (projectId: number) => `/api/v1/projects/${projectId}/docs/pages`;

test.describe('docs pages linked to code', () => {
  test('a page to review shows the badge and the merged request; marking it reviewed clears both', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await owner.api.post<DocPage>(pages(project.id), {
      title: uniq('Signing'),
      body: 'How tokens are signed.',
    });
    await fakeCodeLinks(page, project, doc, linked(doc.id, [REVIEW]));

    await openAs(page, owner.api, `/projects/${project.id}/docs/${doc.id}`);
    await expect(page.getByTestId('kn-doc-page-review-badge')).toHaveText('To review');
    const review = page.getByTestId('kn-doc-code-review');
    const link = review.getByTestId('kn-doc-review-link');
    await expect(link).toHaveText('#128 Rotate the signing keys');
    await expect(link).toHaveAttribute('href', REVIEW.url);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(page.getByTestId('kn-doc-code-link-repository')).toHaveText('acme/kanop');
    await expect(page.getByTestId('kn-doc-code-link-path')).toHaveText('src/auth/**');
    await expect(page.getByTestId('kn-project-docs-reviews-count')).toHaveText('1');

    await review.getByTestId('kn-doc-code-review-mark-button').click();
    await expect(review).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-page-review-badge')).toHaveCount(0);
    await expect(page.getByTestId('kn-project-docs-reviews-count')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-code-link-repository')).toBeVisible();
  });

  test('the list of pages to review shows the page; marking it reviewed takes it out', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await owner.api.post<DocPage>(pages(project.id), { title: uniq('Signing') });
    await fakeCodeLinks(page, project, doc, linked(doc.id, [REVIEW]));

    await openAs(page, owner.api, `/projects/${project.id}/docs/${doc.id}`);
    const reviewsLink = page.getByTestId('kn-project-docs-reviews-link');
    await reviewsLink.click();
    await expect(page).toHaveURL(/\/docs\/reviews$/);
    await expect(reviewsLink).toHaveAttribute('aria-current', 'page');
    const row = page.getByTestId(`kn-docs-reviews-row-${doc.id}`);
    await expect(row.getByTestId('kn-docs-reviews-page-link')).toContainText(doc.title);
    await expect(row.getByTestId('kn-doc-review-link')).toHaveAttribute('href', REVIEW.url);
    await expect(row.getByTestId('kn-docs-reviews-repository-link')).toHaveAttribute(
      'href',
      REPOSITORY.webUrl,
    );

    await row.getByTestId(`kn-docs-reviews-mark-button-${doc.id}`).click();
    await expect(row).toHaveCount(0);
    await expect(page.getByTestId('kn-docs-reviews-empty')).toBeVisible();
    await expect(page.getByTestId('kn-project-docs-reviews-count')).toHaveCount(0);
    await page.getByTestId('kn-docs-reviews-back-link').click();
    await expect(page).toHaveURL(new RegExp(`/docs/${doc.id}$`));
  });

  test('a stakeholder reads the list and the notice without the write actions', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const stakeholder = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, stakeholder.user.id, ['STAKEHOLDER']);
    const doc = await owner.api.post<DocPage>(pages(project.id), {
      title: uniq('Signing'),
      body: 'How tokens are signed.',
    });
    await fakeCodeLinks(page, project, doc, linked(doc.id, [REVIEW]));

    await openAs(page, stakeholder.api, `/projects/${project.id}/docs/reviews`);
    const row = page.getByTestId(`kn-docs-reviews-row-${doc.id}`);
    await expect(row.getByTestId('kn-doc-review-link')).toBeVisible();
    await expect(row.getByRole('button')).toHaveCount(0);

    await row.getByTestId('kn-docs-reviews-page-link').click();
    await expect(page.getByTestId('kn-doc-code-review')).toBeVisible();
    await expect(page.getByTestId('kn-doc-code-review-mark-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-page-edit-button')).toHaveCount(0);
  });

  test('in write mode a writer links the page to code, changes the paths and removes the link', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await owner.api.post<DocPage>(pages(project.id), {
      title: uniq('Signing'),
      body: 'How tokens are signed.',
    });
    const state = await fakeCodeLinks(page, project, doc, unlinked(doc.id));

    await openAs(page, owner.api, `/projects/${project.id}/docs/${doc.id}`);
    await expect(page.getByTestId('kn-doc-code-link-add-button')).toHaveCount(0);
    await enterWriteMode(page);
    await page.getByTestId('kn-doc-code-link-add-button').click();

    const form = page.getByTestId('kn-doc-code-link-form');
    await form.getByTestId('kn-doc-code-link-save-button').click();
    await expect(form.getByTestId('kn-doc-code-link-repository-error')).toHaveText(
      'Choose a repository.',
    );
    await expect(form.getByTestId('kn-doc-code-link-paths-error')).toHaveText(
      'Add at least one path.',
    );
    await form
      .getByTestId('kn-doc-code-link-repository-select')
      .locator('xpath=ancestor::tui-textfield[1]')
      .click();
    await expect(
      page.getByTestId(`kn-doc-code-link-repository-option-${REPOSITORY.id}`),
    ).toContainText('(GitHub)');
    await page.getByRole('option', { name: 'acme/kanop' }).click();
    const paths = form.getByTestId('kn-doc-code-link-paths-input');
    await paths.fill('src/auth/**');
    await paths.press('Enter');
    await paths.fill('docs/signing.md');
    await paths.press('Enter');
    await expect(form.getByTestId('kn-doc-code-link-path-chip')).toHaveCount(2);
    await form.getByTestId('kn-doc-code-link-save-button').click();

    await expect(form).toHaveCount(0);
    await expect(page.getByText('Link to code saved')).toBeVisible();
    expect(state.sent).toEqual([
      { repositoryId: REPOSITORY.id, paths: ['src/auth/**', 'docs/signing.md'] },
    ]);
    await expect(page.getByTestId('kn-doc-code-link-path')).toHaveText([
      'src/auth/**',
      'docs/signing.md',
    ]);

    await page.getByTestId('kn-doc-code-link-edit-button').click();
    await page.getByTestId('kn-doc-code-link-remove-button').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Remove link' }).last().click();
    await expect(page.getByTestId('kn-doc-code-link-form')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-code-link')).toHaveCount(0);
    await expect(page.getByTestId('kn-doc-code-link-add-button')).toBeVisible();
    await expect(page.getByText('Link to code removed')).toBeVisible();
  });

  test('a page with many paths shows three and opens the others from a chip', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const doc = await owner.api.post<DocPage>(pages(project.id), { title: uniq('Signing') });
    const paths = ['src/auth/**', 'src/keys/**', 'docs/signing.md', 'db/keys.sql', 'ops/rotate.sh'];
    await fakeCodeLinks(page, project, doc, { ...linked(doc.id), paths });

    await openAs(page, owner.api, `/projects/${project.id}/docs/${doc.id}`);
    const line = page.getByTestId('kn-doc-code-link');
    await expect(line.getByTestId('kn-doc-code-link-path')).toHaveText(paths.slice(0, 3));
    await line.getByTestId('kn-doc-code-link-more-paths').click();
    await expect(
      page.getByTestId('kn-doc-code-link-more-paths-list').getByTestId('kn-doc-code-link-path'),
    ).toHaveText(paths.slice(3));
  });
});
