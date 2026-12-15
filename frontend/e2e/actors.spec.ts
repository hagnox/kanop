// SPDX-License-Identifier: AGPL-3.0-only
import type { Locator, Page } from '@playwright/test';
import { dialog, expect, notification, openAs, test, uniq } from './fixtures';

/**
 * Contrast ratio of the element's text against what is painted behind it: a 1x1 canvas composites the
 * theme's base and the backgrounds of its ancestors, and resolves any colour syntax (rgb, color(),
 * oklab) to sRGB.
 */
function contrastOnGround(element: Locator): Promise<number> {
  return element.evaluate((el) => {
    const layers: string[] = [getComputedStyle(el).color];
    for (let node: Element | null = el; node; node = node.parentElement) {
      layers.push(getComputedStyle(node).backgroundColor);
    }
    // No element paints the page ground: it is the theme's base colour.
    const probe = document.body.appendChild(document.createElement('span'));
    probe.style.color = 'var(--tui-background-base)';
    const base = getComputedStyle(probe).color;
    probe.remove();
    const pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const paint = (colors: string[]) => {
      pixel.fillStyle = base;
      pixel.fillRect(0, 0, 1, 1);
      for (const color of colors) {
        pixel.fillStyle = color;
        pixel.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data;
      return [r, g, b].map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
    };
    const luminance = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const grounds = layers.slice(1).reverse();
    const back = luminance(paint(grounds));
    const text = luminance(paint([...grounds, layers[0]]));
    return (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05);
  });
}

const actorRow = (page: Page, name: string) =>
  page.getByTestId('kn-actors-list').getByRole('listitem').filter({ hasText: name });
const detail = (page: Page) => page.getByTestId('kn-story-detail');

async function createActor(page: Page, name: string) {
  await page.getByTestId('kn-actors-new').click();
  await page.getByTestId('kn-actor-form-name-input').fill(name);
  await page.getByTestId('kn-actor-form-save').click();
  await expect(notification(page, name)).toBeVisible();
}

test.describe('actors', () => {
  test('a duplicate name is refused, and deleting an actor keeps its stories', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const customer = uniq('Customer');
    await openAs(page, owner.api, `/projects/${project.id}/settings/actors`);
    await createActor(page, customer);

    await page.getByTestId('kn-actors-new').click();
    await page.getByTestId('kn-actor-form-name-input').fill(customer.toUpperCase());
    await page.getByTestId('kn-actor-form-save').click();
    await expect(page.getByTestId('kn-actor-form-name-error')).toHaveText(
      'An actor with this name already exists in this project.',
    );
    await page.getByTestId('kn-actor-form-cancel').click();

    const actors = await owner.api.get<{ id: number; name: string }[]>(
      `/api/v1/projects/${project.id}/actors`,
    );
    const story = await owner.api.createStory(project.id);
    await owner.api.put(`/api/v1/projects/${project.id}/stories/${story.id}`, {
      name: story.name,
      type: 'USER_STORY',
      description: '',
      notes: '',
      actorIds: [actors[0].id],
    });
    await page.reload();
    await expect(actorRow(page, customer)).toContainText('1 story');
    await actorRow(page, customer).locator('[data-testid$="-delete"]').click();
    await expect(dialog(page)).toContainText('It is linked to 1 story.');
    await dialog(page).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByTestId('kn-actors-empty')).toBeVisible();

    const kept = await owner.api.get<{ actorIds: number[] }>(
      `/api/v1/projects/${project.id}/stories/${story.id}`,
    );
    expect(kept.actorIds).toEqual([]);
  });

  test('a story written with the "As" helper is linked to the actor, and the backlog filters by actor', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const buyer = uniq('Buyer');
    await owner.api.post(`/api/v1/projects/${project.id}/actors`, { name: buyer });
    await owner.api.post(`/api/v1/projects/${project.id}/actors`, { name: uniq('Admin') });
    const written = await owner.api.createStory(project.id, { name: uniq('Checkout') });
    const other = await owner.api.createStory(project.id, { name: uniq('Reports') });
    await openAs(page, owner.api, `/projects/${project.id}/backlog`);

    await page.getByTestId(`kn-story-row-${written.uid}-open`).click();
    await detail(page).getByTestId('kn-story-detail-actors-as-a').click();
    await page.getByRole('option', { name: buyer }).click();
    await expect(detail(page).getByTestId('kn-story-detail-description-input')).toHaveValue(
      `As ${buyer}, I want `,
    );
    await expect(detail(page).getByTestId('kn-story-detail-actors-chip')).toContainText(buyer);
    await detail(page)
      .getByTestId('kn-story-detail-description-input')
      .fill(`As ${buyer}, I want to pay by card`);
    await detail(page).getByTestId('kn-story-detail-save-button').click();
    await expect(notification(page, 'Story saved.')).toBeVisible();
    await detail(page).getByTestId('kn-story-detail-close-button').click();

    const filter = page.getByTestId('kn-project-backlog-actor-filter');
    await filter.click();
    await page.getByRole('option', { name: buyer }).click();
    await expect(page.getByTestId(`kn-story-row-${written.uid}`)).toBeVisible();
    await expect(page.getByTestId(`kn-story-row-${other.uid}`)).toHaveCount(0);

    await expect(page).toHaveURL(/[?&]actor=\d+/);
    await page.reload();
    await expect(page.getByTestId(`kn-story-row-${written.uid}`)).toBeVisible();
    await expect(page.getByTestId(`kn-story-row-${other.uid}`)).toHaveCount(0);
    await expect(filter).toHaveValue(buyer);
  });

  test('the number of stories of an actor opens the backlog filtered on it', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const actor = await owner.api.post<{ id: number }>(`/api/v1/projects/${project.id}/actors`, {
      name: uniq('Buyer'),
    });
    const linked = await owner.api.createStory(project.id, { name: uniq('Checkout') });
    await owner.api.put(`/api/v1/projects/${project.id}/stories/${linked.id}`, {
      name: linked.name,
      type: 'USER_STORY',
      description: '',
      notes: '',
      actorIds: [actor.id],
    });
    const other = await owner.api.createStory(project.id, { name: uniq('Reports') });
    await openAs(page, owner.api, `/projects/${project.id}/settings/actors`);

    await page.getByTestId(`kn-actor-${actor.id}-count`).click();
    await expect(page.getByTestId('kn-project-backlog-view-all')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.getByTestId(`kn-story-row-${linked.uid}`)).toBeVisible();
    await expect(page.getByTestId(`kn-story-row-${other.uid}`)).toHaveCount(0);

    await page.goBack();
    await expect(page.getByTestId('kn-actors-list')).toBeVisible();
  });

  test('a long actor name stays readable, its stories link is legible and opens a readable filter', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const name = `${uniq('Customer')} service representative of the northern regional office`;
    const actor = await owner.api.post<{ id: number }>(`/api/v1/projects/${project.id}/actors`, {
      name,
    });
    const story = await owner.api.createStory(project.id, { name: uniq('Refund') });
    await owner.api.put(`/api/v1/projects/${project.id}/stories/${story.id}`, {
      name: story.name,
      type: 'USER_STORY',
      description: '',
      notes: '',
      actorIds: [actor.id],
    });
    await page.setViewportSize({ width: 375, height: 800 });
    await openAs(page, owner.api, `/projects/${project.id}/settings/actors`);
    // On a phone the whole name is shown: no hint on a cut name can be opened by touch.
    const shownName = page.getByTestId(`kn-actor-${actor.id}-name`);
    await expect(shownName).toHaveText(name);
    expect(await shownName.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);

    await page.setViewportSize({ width: 1280, height: 800 });
    const count = page.getByTestId(`kn-actor-${actor.id}-count`);
    // Hover colour against the card, in both themes: at least 4.5:1 (Taiga's own is about 3.4:1).
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      const body = expect(page.locator('body'));
      await (colorScheme === 'dark'
        ? body.toHaveAttribute('tuitheme', 'dark')
        : body.not.toHaveAttribute('tuitheme', 'dark'));
      await page.mouse.move(0, 0);
      await count.hover();
      await expect(count).toHaveCSS('text-decoration-line', 'underline');
      // The colour eases in over Taiga's transition.
      await expect.poll(() => contrastOnGround(count)).toBeGreaterThanOrEqual(4.5);
    }
    await page.emulateMedia({ colorScheme: 'light' });
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    await count.focus();
    await expect(count).toHaveCSS('outline-width', '2px');

    await count.click();
    const filter = page.getByTestId('kn-project-backlog-actor-filter');
    await expect(filter).toHaveValue(name);
    await filter.focus();
    // Chrome drops the ellipsis of a focused field; its start stays in view, not its tail.
    await expect
      .poll(() => filter.evaluate((el: HTMLInputElement) => [el.selectionStart, el.scrollLeft]))
      .toEqual([0, 0]);
  });

  test('a long actor name cut in its chip shows in full in a hint', async ({ page, newUser }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const name = `${uniq('Coordinator')} of the regional procurement office for the public hospitals of the north`;
    const actor = await owner.api.post<{ id: number }>(`/api/v1/projects/${project.id}/actors`, {
      name,
    });
    const story = await owner.api.createStory(project.id, { name: uniq('Tender') });
    await owner.api.put(`/api/v1/projects/${project.id}/stories/${story.id}`, {
      name: story.name,
      type: 'USER_STORY',
      description: '',
      notes: '',
      actorIds: [actor.id],
    });
    await page.setViewportSize({ width: 768, height: 900 });
    await openAs(page, owner.api, `/projects/${project.id}/backlog?story=${story.id}`);

    const chip = detail(page).getByTestId('kn-story-detail-actors-chip');
    await expect(chip).toBeVisible();
    await chip.hover();
    await expect(page.locator('tui-hint')).toHaveText(name);
  });

  test('a team member reads the actors but cannot change them', async ({ page, newUser }) => {
    const owner = await newUser();
    const member = await newUser();
    const project = await owner.api.createProject();
    await owner.api.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
    const name = uniq('Visitor');
    await owner.api.post(`/api/v1/projects/${project.id}/actors`, { name });
    await openAs(page, member.api, `/projects/${project.id}/settings/actors`);

    await expect(actorRow(page, name)).toContainText('0 stories');
    await expect(page.getByTestId('kn-actors-new')).toHaveCount(0);
    await expect(actorRow(page, name).locator('[data-testid$="-delete"]')).toHaveCount(0);
  });
});
