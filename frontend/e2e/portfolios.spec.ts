// SPDX-License-Identifier: AGPL-3.0-only
import {
  addDays,
  createUser,
  dialog,
  expect,
  notification,
  openAs,
  pickOptionByKeyboard,
  projectKey,
  randomPassword,
  test,
  today,
  uniq,
} from './fixtures';

test.describe('portfolios', () => {
  test('a product owner creates a portfolio with a project, follows it, edits and deletes it', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const project = await owner.api.createProject();
    const release = await owner.api.createRelease(project.id, { name: uniq('Release') });
    const sprint = await owner.api.createSprint(project.id, release.id, {
      startDate: today(),
      endDate: addDays(13),
    });
    await owner.api.activateSprint(project.id, sprint.id);
    const fkey = projectKey();
    const name = uniq('Hospitals');

    await openAs(page, owner.api, '/portfolios');
    await expect(page.getByTestId('kn-portfolios-empty')).toBeVisible();
    await page.getByTestId('kn-portfolios-empty-create-button').click();
    const form = dialog(page);
    await form.getByTestId('kn-portfolio-form-key-input').fill(fkey.toLowerCase());
    await form.getByTestId('kn-portfolio-form-name-input').fill(name);
    await form.getByTestId('kn-portfolio-form-projects-input').click();
    await page.getByTestId(`kn-portfolio-form-projects-option-${project.id}`).click();
    await page.keyboard.press('Escape');
    await expect(form.getByTestId('kn-portfolio-form-owner-note')).toBeVisible();
    await form.getByTestId('kn-portfolio-form-submit-button').click();

    await expect(page).toHaveURL(/\/portfolios\/\d+$/);
    await expect(page.getByTestId('kn-portfolio-title')).toContainText(`${fkey} · ${name}`);
    await expect(page.getByTestId('kn-portfolio-role')).toContainText('Business owner');
    const card = page.getByTestId(`kn-portfolio-project-${project.pkey}`);
    await expect(card.getByTestId('kn-portfolio-project-release')).toContainText(release.name);
    await expect(card.getByTestId('kn-portfolio-project-sprint')).toContainText('In progress');
    await expect(card).toHaveAttribute('href', new RegExp(`/projects/${project.pkey}$`));

    await page.getByTestId('kn-portfolio-edit-button').click();
    await dialog(page).getByTestId('kn-portfolio-form-name-input').fill(`${name} 2`);
    await dialog(page).getByTestId('kn-portfolio-form-submit-button').click();
    await expect(page.getByTestId('kn-portfolio-title')).toContainText(`${name} 2`);

    await page.getByTestId('kn-portfolio-delete-button').click();
    await dialog(page).getByTestId('kn-confirm-dialog-yes').click();
    await expect(page).toHaveURL(/\/portfolios$/);
    await expect(notification(page, fkey)).toBeVisible();
    await expect(page.getByTestId('kn-portfolios-empty')).toBeVisible();
    expect((await owner.api.get<unknown[]>('/api/v1/portfolios')).length).toBe(0);
  });

  test('a taken key is shown on its field', async ({ page, newUser }) => {
    const owner = await newUser();
    const fkey = projectKey();
    await owner.api.post('/api/v1/portfolios', { fkey, name: uniq('First') });

    await openAs(page, owner.api, '/portfolios');
    await page.getByTestId('kn-portfolios-create-button').click();
    await dialog(page).getByTestId('kn-portfolio-form-key-input').fill(fkey);
    await dialog(page).getByTestId('kn-portfolio-form-name-input').fill(uniq('Second'));
    await dialog(page).getByTestId('kn-portfolio-form-submit-button').click();
    await expect(dialog(page).getByTestId('kn-portfolio-form-key-error')).toContainText(
      'already used',
    );
  });

  test('the page says which project is out of line and charts the points done per sprint', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const [alpha, beta, late] = await Promise.all(
      ['Alpha', 'Beta', 'Late'].map((name) => owner.api.createProject({ name: uniq(name) })),
    );
    const kanban = await owner.api.createProject({ name: uniq('Flow'), type: 'KANBAN' });
    for (const project of [alpha, beta]) {
      const release = await owner.api.createRelease(project.id);
      const sprint = await owner.api.createSprint(project.id, release.id, {
        startDate: today(),
        endDate: addDays(13),
      });
      if (project === alpha) {
        const story = await owner.api.readyStory(project.id, { effort: 5 });
        await owner.api.planStory(project.id, story.id, sprint.id);
        await owner.api.activateSprint(project.id, sprint.id);
        await owner.api.doneStory(project.id, story.id);
      } else {
        await owner.api.activateSprint(project.id, sprint.id);
      }
    }
    const lateRelease = await owner.api.createRelease(late.id, { endDate: addDays(59) });
    await owner.api.createSprint(late.id, lateRelease.id, {
      startDate: addDays(2),
      endDate: addDays(15),
    });
    const created = await owner.api.post<{ id: number }>('/api/v1/portfolios', {
      fkey: projectKey(),
      name: uniq('Hospitals'),
      projectIds: [alpha.id, beta.id, late.id, kanban.id],
    });

    await openAs(page, owner.api, `/portfolios/${created.id}`);
    const alignment = page.getByTestId('kn-portfolio-alignment');
    await expect(alignment).toHaveAttribute('data-status', 'MISALIGNED');
    await expect(alignment).toContainText(`${late.name} (${late.pkey})`);
    await expect(alignment).not.toContainText(alpha.name);

    const legend = page.getByTestId('kn-portfolio-progress-legend');
    await expect(legend.getByTestId(`kn-portfolio-progress-legend-${alpha.pkey}`)).toBeVisible();
    await expect(legend.getByTestId(`kn-portfolio-progress-legend-${beta.pkey}`)).toBeVisible();
    const without = page.getByTestId('kn-portfolio-progress-without');
    await expect(without).toContainText(`${late.name} (${late.pkey})`);
    await expect(without).toContainText(`${kanban.name} (${kanban.pkey})`);
    await page.getByTestId('kn-portfolio-progress-toggle').click();
    await expect(page.getByTestId(`kn-portfolio-progress-cell-0-${alpha.pkey}`)).toHaveText('5');
    await expect(page.getByTestId(`kn-portfolio-progress-cell-0-${beta.pkey}`)).toHaveText('0');
  });

  test('a business owner invites, changes a role and removes a member; the last one stays', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const bob = await newUser();
    const created = await owner.api.post<{ id: number }>('/api/v1/portfolios', {
      fkey: projectKey(),
      name: uniq('Hospitals'),
    });
    await owner.api.put(`/api/v1/portfolios/${created.id}/members/${bob.user.id}`, {
      role: 'STAKEHOLDER',
    });

    await openAs(page, owner.api, `/portfolios/${created.id}`);
    const members = page.getByTestId('kn-portfolio-members');
    await expect(
      members.getByTestId(`kn-portfolio-members-protected-${owner.user.username}`),
    ).toBeVisible();
    await expect(
      members.getByTestId(`kn-portfolio-members-remove-button-${owner.user.username}`),
    ).toHaveCount(0);

    await pickOptionByKeyboard(
      page,
      `kn-portfolio-members-role-select-${bob.user.username}`,
      'Business owner',
    );
    await expect(notification(page, ': Business owner.')).toBeVisible();
    await expect(
      members.getByTestId(`kn-portfolio-members-protected-${owner.user.username}`),
    ).toHaveCount(0);

    await members.getByTestId(`kn-portfolio-members-remove-button-${bob.user.username}`).click();
    await dialog(page).getByTestId('kn-confirm-dialog-yes').click();
    await expect(members.getByTestId(`kn-portfolio-members-row-${bob.user.username}`)).toHaveCount(
      0,
    );

    const email = `${uniq('guest')}@example.test`;
    const invitations = page.getByTestId('kn-portfolio-invitations');
    await expect(notification(page, 'removed from')).toBeVisible();
    const emailInput = invitations.getByTestId('kn-portfolio-invitations-email-input');
    // The confirmation keeps the focus until it has left: typing before that is lost.
    await expect(dialog(page)).toHaveCount(0);
    await emailInput.fill(email);
    await expect(emailInput).toHaveValue(email);
    await expect(invitations.getByTestId('kn-portfolio-invitations-role-select')).toHaveValue(
      'Stakeholder',
    );
    await invitations.getByTestId('kn-portfolio-invitations-invite-button').click();
    // No mail server here: the link notice says what happened and takes the focus, with no
    // notification over it or the new row.
    await expect(invitations.getByTestId('kn-portfolio-invitations-link')).toBeFocused();
    await expect(invitations.getByTestId(`kn-portfolio-invitations-row-${email}`)).toBeVisible();
    await expect(page.locator('tui-notification-alert', { hasText: email })).toHaveCount(0);
  });

  test('a business owner who steps down loses the actions at once', async ({ page, newUser }) => {
    const owner = await newUser();
    const other = await newUser();
    const created = await owner.api.post<{ id: number }>('/api/v1/portfolios', {
      fkey: projectKey(),
      name: uniq('Hospitals'),
    });
    await owner.api.put(`/api/v1/portfolios/${created.id}/members/${other.user.id}`, {
      role: 'BUSINESS_OWNER',
    });

    await openAs(page, owner.api, `/portfolios/${created.id}`);
    await expect(page.getByTestId('kn-portfolio-edit-button')).toBeVisible();
    await pickOptionByKeyboard(
      page,
      `kn-portfolio-members-role-select-${owner.user.username}`,
      'Stakeholder',
    );
    await expect(page.getByTestId('kn-portfolio-edit-button')).toBeVisible();
    await dialog(page).getByTestId('kn-confirm-dialog-yes').click();
    await expect(page.getByTestId('kn-portfolio-edit-button')).toHaveCount(0);
    await expect(page.getByTestId('kn-portfolio-read-only')).toBeVisible();
    const members = page.getByTestId('kn-portfolio-members');
    await expect(
      members.getByTestId(`kn-portfolio-members-role-${owner.user.username}`),
    ).toHaveText('Stakeholder');
    await expect(members.getByRole('button', { name: 'Remove' })).toHaveCount(0);
    await expect(page.getByTestId('kn-portfolio-invitations')).toHaveCount(0);
  });

  test('on a phone the members are stacked and a role changes by clicking its selector', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const bob = await newUser();
    const created = await owner.api.post<{ id: number }>('/api/v1/portfolios', {
      fkey: projectKey(),
      name: uniq('Hospitals'),
    });
    await owner.api.put(`/api/v1/portfolios/${created.id}/members/${bob.user.id}`, {
      role: 'STAKEHOLDER',
    });

    await page.setViewportSize({ width: 375, height: 812 });
    await openAs(page, owner.api, `/portfolios/${created.id}`);
    const members = page.getByTestId('kn-portfolio-members');
    const remove = members.getByTestId(`kn-portfolio-members-remove-button-${bob.user.username}`);
    await expect(remove).toBeVisible();
    const box = (await remove.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    const scroll = members.getByTestId('kn-portfolio-members-table').locator('xpath=..');
    expect(await scroll.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true,
    );

    // A plain click at the centre of the selector, right after the name's hint opened: it must land
    // on the field itself, not on the hint or below the field.
    await members
      .getByTestId(`kn-portfolio-members-row-${bob.user.username}`)
      .getByTestId('kn-portfolio-members-name')
      .hover();
    await expect(page.locator('tui-hint')).toBeVisible();
    await members.getByTestId(`kn-portfolio-members-role-select-${bob.user.username}`).click();
    await expect(page.locator('tui-hint')).toHaveCount(0);
    await page.getByRole('option', { name: 'Business owner' }).click();
    await expect(notification(page, ': Business owner.')).toBeVisible();
    await expect(
      members.getByTestId(`kn-portfolio-members-role-select-${bob.user.username}`),
    ).toHaveValue('Business owner');
  });

  test('on an ultrawide screen the members table follows its section and names are whole', async ({
    page,
    newUser,
    newApi,
    adminApi,
  }) => {
    const owner = await newUser();
    const long = await createUser(newApi, adminApi, {
      username: uniq('u'),
      email: `${uniq('mail')}@example.test`,
      password: randomPassword(),
      firstName: 'Anne-Charlotte Marie-Josephine',
      lastName: 'de La Rochefoucauld-Montmorency',
    });
    const created = await owner.api.post<{ id: number }>('/api/v1/portfolios', {
      fkey: projectKey(),
      name: uniq('Hospitals'),
    });
    await owner.api.put(`/api/v1/portfolios/${created.id}/members/${long.user.id}`, {
      role: 'STAKEHOLDER',
    });

    await page.setViewportSize({ width: 3440, height: 1440 });
    await openAs(page, owner.api, `/portfolios/${created.id}`);
    const members = page.getByTestId('kn-portfolio-members');
    const table = members.getByTestId('kn-portfolio-members-table');
    await expect(table).toBeVisible();
    const section = (await members.boundingBox())!;
    const box = (await table.boundingBox())!;
    expect(box.width).toBeGreaterThan(3000);
    expect(Math.abs(box.width - section.width)).toBeLessThanOrEqual(1);
    const name = members
      .getByTestId(`kn-portfolio-members-row-${long.user.username}`)
      .getByTestId('kn-portfolio-members-name');
    expect(await name.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  });

  test('the read-only role and the protected icon line up with the other rows; the name hint keeps the login whole', async ({
    page,
    newUser,
    newApi,
    adminApi,
  }) => {
    const owner = await createUser(newApi, adminApi, {
      username: uniq('anne-charlotte-rochefoucauld'),
      email: `${uniq('mail')}@example.test`,
      password: randomPassword(),
      firstName: 'Anne-Charlotte Marie-Josephine',
      lastName: 'de La Rochefoucauld-Montmorency',
    });
    const bob = await newUser();
    const created = await owner.api.post<{ id: number }>('/api/v1/portfolios', {
      fkey: projectKey(),
      name: uniq('Hospitals'),
    });
    await owner.api.put(`/api/v1/portfolios/${created.id}/members/${bob.user.id}`, {
      role: 'STAKEHOLDER',
    });

    await openAs(page, owner.api, `/portfolios/${created.id}`);
    const members = page.getByTestId('kn-portfolio-members');
    const roleText = members.getByTestId(`kn-portfolio-members-role-${owner.user.username}`);
    const select = members.getByTestId(`kn-portfolio-members-role-select-${bob.user.username}`);
    const icon = members.getByTestId(`kn-portfolio-members-protected-${owner.user.username}`);
    const remove = members.getByTestId(`kn-portfolio-members-remove-button-${bob.user.username}`);
    for (const width of [1280, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(roleText).toBeVisible();
      const textStart = await roleText.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return range.getBoundingClientRect().left;
      });
      const valueStart = await select.evaluate(
        (element) =>
          element.getBoundingClientRect().left + parseFloat(getComputedStyle(element).paddingLeft),
      );
      expect(Math.abs(textStart - valueStart), `role at ${width}px`).toBeLessThanOrEqual(1);
      const labelStart = await remove.evaluate(
        (element) =>
          element.getBoundingClientRect().left + parseFloat(getComputedStyle(element).paddingLeft),
      );
      const iconStart = (await icon.boundingBox())!.x;
      expect(Math.abs(iconStart - labelStart), `icon at ${width}px`).toBeLessThanOrEqual(1);
    }

    // Above the icon: below it, the hint covered the next row's selector and Remove button.
    await page.setViewportSize({ width: 1280, height: 900 });
    await icon.hover();
    const iconHint = page.locator('tui-hint').filter({ hasText: 'last business owner' });
    await expect(iconHint).toBeVisible();
    expect(
      (await iconHint.boundingBox())!.y + (await iconHint.boundingBox())!.height,
    ).toBeLessThanOrEqual((await icon.boundingBox())!.y);
    await page.mouse.move(0, 0);
    await expect(iconHint).toBeHidden();

    // Keyboard: reaching the icon with Tab opens the same hint, above it, with Taiga's focus ring
    // (a solid outline) rather than the browser's. At 375 px it covers none of the next member's
    // controls either.
    const tabToIcon = async () => {
      // A probe just before the icon starts the Tab sequence there, whatever the row order.
      await icon.evaluate((element) => {
        const probe = document.createElement('button');
        probe.dataset['testid'] = 'probe';
        probe.style.position = 'absolute';
        probe.style.opacity = '0';
        element.before(probe);
        probe.focus();
      });
      await page.keyboard.press('Tab');
      await page.getByTestId('probe').evaluate((element) => element.remove());
      await expect(icon).toBeFocused();
      await expect(iconHint).toBeVisible();
      const hintBox = (await iconHint.boundingBox())!;
      expect(hintBox.y + hintBox.height).toBeLessThanOrEqual((await icon.boundingBox())!.y);
      for (const control of [select, remove]) {
        const box = (await control.boundingBox())!;
        const overlaps =
          hintBox.x < box.x + box.width &&
          box.x < hintBox.x + hintBox.width &&
          hintBox.y < box.y + box.height &&
          box.y < hintBox.y + hintBox.height;
        expect(overlaps).toBe(false);
      }
      expect(await icon.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe(
        'solid',
      );
      await page.keyboard.press('Shift+Tab');
      await expect(iconHint).toBeHidden();
    };
    await tabToIcon();
    await page.setViewportSize({ width: 375, height: 900 });
    await tabToIcon();

    await members
      .getByTestId(`kn-portfolio-members-row-${owner.user.username}`)
      .getByTestId('kn-portfolio-members-name')
      .hover();
    const login = page.getByTestId('kn-portfolio-members-hint-login');
    await expect(login).toHaveText(`(${owner.user.username})`);
    expect(await login.evaluate((element) => element.getClientRects().length)).toBe(1);
  });

  test('a stakeholder sees the members and the page without any action', async ({
    page,
    newUser,
  }) => {
    const owner = await newUser();
    const reader = await newUser();
    const created = await owner.api.post<{ id: number }>('/api/v1/portfolios', {
      fkey: projectKey(),
      name: uniq('Hospitals'),
    });
    await owner.api.put(`/api/v1/portfolios/${created.id}/members/${reader.user.id}`, {
      role: 'STAKEHOLDER',
    });

    await openAs(page, reader.api, `/portfolios/${created.id}`);
    await expect(page.getByTestId('kn-portfolio-read-only')).toBeVisible();
    await expect(page.getByTestId('kn-portfolio-edit-button')).toHaveCount(0);
    const members = page.getByTestId('kn-portfolio-members');
    await expect(
      members.getByTestId(`kn-portfolio-members-role-${owner.user.username}`),
    ).toHaveText('Business owner');
    await expect(members.getByRole('button', { name: 'Remove' })).toHaveCount(0);
    await expect(page.getByTestId('kn-portfolio-invitations')).toHaveCount(0);
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test('the portfolios are in the navigation drawer and the page fits the screen', async ({
      page,
      newUser,
    }) => {
      const owner = await newUser();
      const project = await owner.api.createProject();
      const created = await owner.api.post<{ id: number }>('/api/v1/portfolios', {
        fkey: projectKey(),
        name: uniq('Hospitals'),
        projectIds: [project.id],
      });

      await openAs(page, owner.api, '/projects');
      await page.getByTestId('kn-shell-sidebar-button').click();
      await page.getByTestId('kn-app-nav-portfolios').click();
      await expect(page).toHaveURL(/\/portfolios$/);
      await page
        .getByTestId(/^kn-portfolios-card-/)
        .first()
        .click();
      await expect(page).toHaveURL(new RegExp(`/portfolios/${created.id}$`));
      const card = page.getByTestId(`kn-portfolio-project-${project.pkey}`);
      await expect(card.getByTestId('kn-portfolio-project-release')).toContainText(
        'No current release',
      );
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width).toBeLessThanOrEqual(375);
    });
  });
});
