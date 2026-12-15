// SPDX-License-Identifier: AGPL-3.0-only
import { createHash, randomBytes } from 'node:crypto';
import { Page, request as playwrightRequest } from '@playwright/test';
import {
  BASE_PATH,
  SECURITY_POLICY_MESSAGE,
  app,
  expect,
  instanceKey,
  openAs,
  test,
} from './fixtures';

const CSRF_COOKIE = '__Host-XSRF-TOKEN';
// The redirect URI of the kanop-mcp client in the default configuration.
const CALLBACK = 'http://127.0.0.1:6274/oauth/callback';

/** The global stylesheet applied: it would stay unapplied if the policy refused it or its loader. */
async function expectStyled(page: Page, path: string) {
  await expect(page.locator('tui-root'), path).toBeVisible();
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          getComputedStyle(document.documentElement).getPropertyValue('--tui-background-base'),
        ),
      { message: `theme variables on ${path}` },
    )
    .not.toBe('');
}

async function signIn(page: Page, username: string, password: string) {
  await page.getByTestId('kn-login-username-input').fill(username);
  await page.getByTestId('kn-login-password-input').fill(password);
  await page.getByTestId('kn-login-submit-button').click();
}

interface Authorization {
  url: string;
  verifier: string;
}

/** An authorization request of a public client with PKCE, as a command line or an MCP client sends it. */
function authorization(
  scope = 'openid kanop.mcp',
  endpoint = 'oauth2/authorize',
  state = 'e2e-state',
): Authorization {
  const verifier = randomBytes(32).toString('base64url');
  const query = new URLSearchParams({
    response_type: 'code',
    client_id: 'kanop-mcp',
    scope,
    redirect_uri: CALLBACK,
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
  });
  return { url: `${endpoint}?${query}`, verifier };
}

/**
 * The callback URLs the browser is sent to. Only requests are watched: nothing listens on the callback
 * port, so each navigation there fails.
 */
function watchCallbacks(page: Page): URL[] {
  const callbacks: URL[] = [];
  page.on('request', (request) => {
    if (request.url().startsWith(CALLBACK)) {
      callbacks.push(new URL(request.url()));
    }
  });
  return callbacks;
}

/** Every request of the page to another origin than the application's and the client's callback. */
function watchForeignRequests(page: Page, baseURL: string): string[] {
  const foreign: string[] = [];
  page.on('request', (request) => {
    const origin = new URL(request.url()).origin;
    if (origin !== new URL(baseURL).origin && !request.url().startsWith(CALLBACK)) {
      foreign.push(request.url());
    }
  });
  return foreign;
}

/** Opens the consent page and checks that it is the application's, under the main policy. */
async function expectConsentPage(page: Page, scopes: string[]) {
  await expect(page).toHaveURL(/\/consent\?/);
  await expect(page.getByTestId('kn-consent-client')).toContainText('kanop-mcp');
  for (const scope of scopes) {
    await expect(page.getByTestId(`kn-consent-scope-${scope}`)).toBeVisible();
  }
  await expectStyled(page, '/consent');
}

async function answerConsent(
  page: Page,
  button: 'allow' | 'cancel',
  callbacks: URL[],
  baseURL: string,
) {
  const before = callbacks.length;
  await page.getByTestId(`kn-consent-${button}-button`).click();
  await expect.poll(() => callbacks.length).toBeGreaterThan(before);
  // The failed navigation to the callback commits chrome-error://; the next goto must wait for it.
  await expect.poll(() => page.url()).not.toContain(baseURL);
  return callbacks.at(-1)!;
}

async function exchangeCode(baseURL: string, path: string, code: string, verifier: string) {
  const anonymous = await playwrightRequest.newContext({ baseURL });
  try {
    const response = await anonymous.post(path, {
      form: {
        grant_type: 'authorization_code',
        code,
        redirect_uri: CALLBACK,
        client_id: 'kanop-mcp',
        code_verifier: verifier,
      },
    });
    expect(response.status()).toBe(200);
    return ((await response.json()) as { access_token: string }).access_token;
  } finally {
    await anonymous.dispose();
  }
}

async function listTools(baseURL: string, token: string | null) {
  const anonymous = await playwrightRequest.newContext({ baseURL });
  try {
    return await anonymous.post('mcp', {
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        Accept: 'application/json, text/event-stream',
        'Content-Type': 'application/json',
      },
      data: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    });
  } finally {
    await anonymous.dispose();
  }
}

/** The path of a discovery URL: the e2e server answers on its own port, not on its configured public URL. */
const pathOf = (url: string) => {
  const parsed = new URL(url);
  return `${parsed.pathname}${parsed.search}`;
};

const kanopSource = (baseURL: string) => (BASE_PATH ? baseURL : "'self'");

test.describe('browser security', () => {
  test('pages carry the security policies and the CSRF cookie is host-only and Secure', async ({
    page,
    context,
    baseURL,
  }) => {
    const response = await page.goto('login');
    const headers = response!.headers();
    expect(headers['content-security-policy']).toContain(`script-src ${kanopSource(baseURL!)};`);
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['referrer-policy']).toBe('same-origin');
    expect(headers['permissions-policy']).toContain('camera=()');
    await expect(page.getByTestId('kn-login-form')).toBeVisible();

    await expect
      .poll(async () => (await context.cookies()).map((cookie) => cookie.name))
      .toContain(CSRF_COOKIE);
    const cookies = await context.cookies();
    expect(cookies.find((cookie) => cookie.name === CSRF_COOKIE)).toMatchObject({
      domain: 'localhost',
      path: '/',
      secure: true,
      httpOnly: false,
    });
    expect(cookies.map((cookie) => cookie.name)).not.toContain('XSRF-TOKEN');
  });

  test('an inline script injected into a page is refused and reported', async ({
    browser,
    baseURL,
  }) => {
    // Its own context: this violation is expected, the fixture fails a test on any other one.
    const context = await browser.newContext({ baseURL });
    const messages: string[] = [];
    context.on('console', (message) => messages.push(message.text()));
    const page = await context.newPage();
    await page.goto('login');
    await expect(page.getByTestId('kn-login-form')).toBeVisible();

    const ran = await page.evaluate(() => {
      const script = document.createElement('script');
      script.textContent = 'document.body.dataset["injected"] = "yes"';
      document.head.append(script);
      return document.body.dataset['injected'] === 'yes';
    });

    expect(ran).toBe(false);
    await expect.poll(() => messages.some((text) => SECURITY_POLICY_MESSAGE.test(text))).toBe(true);
    await context.close();
  });

  test('under a base path, a script of another application of the same host is refused, one of Kanop runs', async ({
    browser,
    baseURL,
  }) => {
    test.skip(!BASE_PATH, "at the root the policy keeps 'self': the whole origin is Kanop's");
    const origin = new URL(baseURL!).origin;
    const context = await browser.newContext({ baseURL });
    const messages: string[] = [];
    context.on('console', (message) => messages.push(message.text()));
    const page = await context.newPage();
    // The browser checks the policy before the request: a refused script never reaches these routes.
    const script = (flag: string) => ({
      contentType: 'text/javascript',
      body: `document.body.dataset['${flag}'] = 'yes';`,
    });
    await page.route(`${origin}/sibling/app.js`, (route) => route.fulfill(script('sibling')));
    await page.route(`${baseURL}e2e-inside.js`, (route) => route.fulfill(script('inside')));
    await page.goto('login');
    await expect(page.getByTestId('kn-login-form')).toBeVisible();

    await page.evaluate(
      (sources) =>
        sources.forEach((src) => {
          const element = document.createElement('script');
          element.src = src;
          document.head.append(element);
        }),
      [`${origin}/sibling/app.js`, `${baseURL}e2e-inside.js`],
    );

    await expect(page.locator('body')).toHaveAttribute('data-inside', 'yes');
    await expect
      .poll(() => messages.filter((text) => SECURITY_POLICY_MESSAGE.test(text)))
      .toEqual([expect.stringContaining(`${origin}/sibling/app.js`)]);
    await expect(page.locator('body')).not.toHaveAttribute('data-sibling', 'yes');
    await context.close();
  });

  test('a planted CSRF cookie or a _csrf form parameter does not pass the CSRF check', async ({
    newUser,
    baseURL,
  }) => {
    const { user } = await newUser();
    const login = async (
      headers: Record<string, string>,
      parameters: Record<string, string> = {},
    ) => {
      const ctx = await playwrightRequest.newContext({ baseURL });
      const response = await ctx.post('api/v1/auth/login', {
        form: { username: user.username, password: user.password, ...parameters },
        headers: { Accept: 'application/json', ...headers },
      });
      await ctx.dispose();
      return response.status();
    };

    expect(await login({ Cookie: 'XSRF-TOKEN=known-value', 'X-XSRF-TOKEN': 'known-value' })).toBe(
      403,
    );
    expect(await login({ Cookie: `${CSRF_COOKIE}=known-value` }, { _csrf: 'known-value' })).toBe(
      403,
    );
    expect(
      await login({ Cookie: `${CSRF_COOKIE}=known-value`, 'X-XSRF-TOKEN': 'known-value' }),
    ).toBe(200);
  });

  test('a command line OAuth client goes through the login and the consent page, cancel and allow', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const { user } = await newUser();
    const callbacks = watchCallbacks(page);
    const foreign = watchForeignRequests(page, baseURL!);

    await page.goto(authorization().url);
    await expect(page).toHaveURL(/\/login$/);
    const consentDocument = page.waitForResponse(
      (response) =>
        response.url().includes('/consent?') && response.request().resourceType() === 'document',
    );
    await signIn(page, user.username, user.password);
    const headers = (await consentDocument).headers();
    const policy =
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
      "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";
    expect(headers['content-security-policy']).toBe(
      policy.replaceAll("'self'", kanopSource(baseURL!)),
    );
    expect(headers['referrer-policy']).toBe('same-origin');
    await expectConsentPage(page, ['kanop.mcp']);

    const cancelled = await answerConsent(page, 'cancel', callbacks, baseURL!);
    expect(cancelled.searchParams.get('error')).toBe('access_denied');
    expect(cancelled.searchParams.get('state')).toBe('e2e-state');

    const allowed = authorization();
    await page.goto(allowed.url);
    await expectConsentPage(page, ['kanop.mcp']);
    await page.reload();
    await expectConsentPage(page, ['kanop.mcp']);
    const callback = await answerConsent(page, 'allow', callbacks, baseURL!);
    expect(callback.searchParams.get('state')).toBe('e2e-state');
    const token = await exchangeCode(
      baseURL!,
      'oauth2/token',
      callback.searchParams.get('code')!,
      allowed.verifier,
    );
    expect((await listTools(baseURL!, token)).status()).toBe(200);
    expect(foreign).toEqual([]);
  });

  test('an MCP client discovers the server, and the user allows it on the consent page', async ({
    page,
    newUser,
    baseURL,
  }) => {
    const { user } = await newUser();
    const callbacks = watchCallbacks(page);
    const foreign = watchForeignRequests(page, baseURL!);

    const unauthorized = await listTools(baseURL!, null);
    expect(unauthorized.status()).toBe(401);
    const metadataUrl = /resource_metadata="([^"]+)"/.exec(
      unauthorized.headers()['www-authenticate'] ?? '',
    )?.[1];
    expect(metadataUrl).toBeTruthy();
    const discovery = await playwrightRequest.newContext({ baseURL });
    const resource = (await (await discovery.get(pathOf(metadataUrl!))).json()) as {
      authorization_servers: string[];
      scopes_supported: string[];
    };
    expect(resource.scopes_supported).toContain('kanop.mcp');
    const server = (await (
      await discovery.get(
        `${pathOf(resource.authorization_servers[0]).replace(/\/$/, '')}/.well-known/oauth-authorization-server`,
      )
    ).json()) as { authorization_endpoint: string; token_endpoint: string };
    await discovery.dispose();

    const request = authorization(
      'openid profile kanop.mcp',
      pathOf(server.authorization_endpoint),
      'mcp-state',
    );
    await page.goto(request.url);
    await signIn(page, user.username, user.password);
    await expectConsentPage(page, ['profile', 'kanop.mcp']);
    const callback = await answerConsent(page, 'allow', callbacks, baseURL!);
    expect(callback.searchParams.get('state')).toBe('mcp-state');
    const token = await exchangeCode(
      baseURL!,
      pathOf(server.token_endpoint),
      callback.searchParams.get('code')!,
      request.verifier,
    );
    expect((await listTools(baseURL!, token)).status()).toBe(200);

    // Consent given: the next authorization goes straight back to the client.
    const again = authorization('openid profile kanop.mcp', pathOf(server.authorization_endpoint));
    await page.goto(again.url).catch(() => undefined);
    await expect
      .poll(() => callbacks.at(-1)?.searchParams.get('code'))
      .not.toBe(callback.searchParams.get('code'));
    expect(foreign).toEqual([]);
  });

  test('the theme script runs from its file before the application starts', async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, 'true'), instanceKey('kn-theme'));
    await page.route(/\/main-[^/]*\.js$/, (route) => route.abort());
    await page.goto('login');
    await expect(page.locator('body')).toHaveAttribute('tuitheme', 'dark');
  });

  test('public and signed-in entry points load under the policies, also after a reload', async ({
    page,
    newUser,
  }) => {
    for (const path of ['/login', '/register', '/forgot-password', '/reset-password']) {
      await page.goto(app(path));
      await expectStyled(page, path);
      await page.reload();
      await expectStyled(page, path);
    }

    const { api } = await newUser();
    const project = await api.createProject();
    await openAs(page, api, '/projects');
    const projectPaths = ['backlog', 'planning', 'board', 'features', 'members', 'settings'].map(
      (tab) => `/projects/${project.id}/${tab}`,
    );
    for (const path of ['/projects', ...projectPaths, '/profile', '/settings/tokens']) {
      await page.goto(app(path));
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expectStyled(page, path);
      await page.reload();
      await expectStyled(page, path);
    }
  });
});
