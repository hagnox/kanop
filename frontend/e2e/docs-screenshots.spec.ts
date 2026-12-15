// SPDX-License-Identifier: AGPL-3.0-only
import { mkdirSync } from 'node:fs';
import { Server, createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { Browser, Locator, Page } from '@playwright/test';
import {
  Api,
  PNG,
  TestProject,
  TestUser,
  addDays,
  dialog,
  expect,
  pickOption,
  randomPassword,
  createUser,
  test,
  app,
  instanceKey,
} from './fixtures';
import { enterWriteMode, openSourceEditor } from './doc-modes';

// Regenerates the screenshots of the documentation site (site/src/assets/screenshots/<lang>/).
// Opt-in: KANOP_DOCS_SHOTS=1 npx playwright test e2e/docs-screenshots.spec.ts
test.skip(
  !process.env['KANOP_DOCS_SHOTS'],
  'Documentation screenshots are opt-in (KANOP_DOCS_SHOTS=1)',
);

type Lang = 'en' | 'fr';

/** A page linked to code with two merged requests to review, one set per language. */
const CODE_LINK_SAMPLE: Record<
  Lang,
  { project: string; title: string; body: string; repository: string; reviews: [number, string][] }
> = {
  en: {
    project: 'Payments',
    title: 'Token signing',
    body: [
      'Access tokens are signed with an RSA key kept by the payments API.',
      '',
      '## Key rotation',
      '',
      'A new key is made every 90 days. The previous key stays to verify the tokens it signed until they expire.',
    ].join('\n'),
    repository: 'acme/payments',
    reviews: [
      [128, 'Rotate the signing keys every 90 days'],
      [131, 'Drop the legacy session cookie'],
    ],
  },
  fr: {
    project: 'Paiements',
    title: 'Signature des jetons',
    body: [
      "Les jetons d'accès sont signés avec une clé RSA gardée par l'API de paiement.",
      '',
      '## Rotation des clés',
      '',
      "Une nouvelle clé est créée tous les 90 jours. L'ancienne reste pour vérifier les jetons qu'elle a signés jusqu'à leur expiration.",
    ].join('\n'),
    repository: 'acme/paiements',
    reviews: [
      [128, 'Changer les clés de signature tous les 90 jours'],
      [131, "Retirer l'ancien cookie de session"],
    ],
  },
};

type Role = 'PRODUCT_OWNER' | 'SCRUM_MASTER' | 'TEAM_MEMBER' | 'STAKEHOLDER';

interface Person {
  key: 'po' | 'sm' | 'dev1' | 'dev2' | 'sh';
  firstName: string;
  lastName: string;
  role: Role;
}

/** The conversation of the assistant panel shot: a read answered, then a change waiting. */
const ASSISTANT_PANEL_SAMPLE: Record<
  Lang,
  {
    project: string;
    story: string;
    renamed: string;
    question: string;
    answer: string;
    request: string;
  }
> = {
  en: {
    project: 'Web shop',
    story: 'Login form',
    renamed: 'Sign-in form with password reset',
    question: 'Which stories are still in the sandbox?',
    answer:
      'One story waits in the sandbox: **Login form**, suggested yesterday, not estimated yet.',
    request: 'Rename it to "Sign-in form with password reset".',
  },
  fr: {
    project: 'Boutique en ligne',
    story: 'Formulaire de connexion',
    renamed: 'Formulaire de connexion avec mot de passe oublié',
    question: 'Quelles stories sont encore dans le bac à sable ?',
    answer:
      'Une story attend dans le bac à sable : **Formulaire de connexion**, proposée hier, pas encore estimée.',
    request: 'Renomme-la « Formulaire de connexion avec mot de passe oublié ».',
  },
};

function message(
  id: number,
  role: 'USER' | 'ASSISTANT' | 'TOOL',
  change: Record<string, unknown>,
): Record<string, unknown> {
  return {
    id,
    role,
    content: null,
    toolName: null,
    toolError: false,
    arguments: null,
    before: null,
    confirmation: null,
    createdAt: '2026-12-02T09:00:00Z',
    ...change,
  };
}

/** A configured assistant as the server answers it: Anthropic, key stored, consent given, two projects, a cap. */
const ASSISTANT_SAMPLE: Record<
  Lang,
  { settings: Record<string, unknown>; projects: Record<string, unknown>[] }
> = {
  en: {
    settings: assistantSample('sofia.almeida'),
    projects: [
      assistantProject(11, 'Payments', 'PAY'),
      assistantProject(12, 'Mobile app', 'MOB'),
      assistantProject(13, 'Internal tools', 'OPS'),
    ],
  },
  fr: {
    settings: assistantSample('sofia.almeida'),
    projects: [
      assistantProject(11, 'Paiements', 'PAY'),
      assistantProject(12, 'Application mobile', 'MOB'),
      assistantProject(13, 'Outils internes', 'OPS'),
    ],
  },
};

const tagSample = (names: [string, string, string, string, string][]) => ({
  tags: (projectId: number) =>
    names.map(([name, color, description, scope, archived], index) => ({
      id: index + 1,
      name,
      color,
      description: description || null,
      scope,
      projectId: scope === 'GLOBAL' ? null : projectId,
      archived: archived === 'archived',
    })),
});

const TAG_SAMPLE: Record<
  Lang,
  {
    project: string;
    pickerProject: string;
    notesProject: string;
    story: string;
    feature: string;
    tags: (projectId: number) => unknown[];
  }
> = {
  en: {
    project: 'Online store',
    pickerProject: 'Mobile store',
    notesProject: 'Store front',
    story: 'Pay with a saved card',
    feature: 'Payment by card and wallet',
    ...tagSample([
      ['checkout', '#ff6b1c', 'Cart, payment and order confirmation', 'PROJECT', ''],
      ['mobile', '#297afc', 'Shown on phones and tablets', 'PROJECT', ''],
      ['performance', '#27d285', '', 'PROJECT', ''],
      ['legacy-api', '#78909c', 'Old v1 endpoints, being removed', 'PROJECT', 'archived'],
      ['security', '#ff3e33', 'Needs a security review', 'GLOBAL', ''],
      ['accessibility', '#c88cff', '', 'GLOBAL', ''],
    ]),
  },
  fr: {
    project: 'Boutique en ligne',
    pickerProject: 'Boutique mobile',
    notesProject: 'Vitrine',
    story: 'Payer avec une carte enregistrée',
    feature: 'Paiement par carte et portefeuille',
    ...tagSample([
      ['paiement', '#ff6b1c', 'Panier, paiement et confirmation de commande', 'PROJECT', ''],
      ['mobile', '#297afc', 'Affiché sur téléphones et tablettes', 'PROJECT', ''],
      ['performance', '#27d285', '', 'PROJECT', ''],
      [
        'ancienne-api',
        '#78909c',
        'Anciens points d’accès v1, en cours de retrait',
        'PROJECT',
        'archived',
      ],
      ['sécurité', '#ff3e33', 'Demande une revue de sécurité', 'GLOBAL', ''],
      ['accessibilité', '#c88cff', '', 'GLOBAL', ''],
    ]),
  },
};

function assistantSample(givenBy: string): Record<string, unknown> {
  return {
    provider: 'ANTHROPIC',
    baseUrl: 'https://api.anthropic.com',
    model: 'claude-sonnet',
    apiKeyStored: true,
    enabled: true,
    consent: { origin: 'https://api.anthropic.com', givenAt: '2026-11-30T09:12:00Z', givenBy },
    allowedProjectIds: [11, 12],
    usageCap: 5000,
    usageUnit: 'REQUESTS',
    usagePeriod: 'MONTH',
    usage: { used: 1240, periodStart: '2026-12-01T00:00:00Z', resetsAt: '2027-01-01T00:00:00Z' },
  };
}

/** The tokens of the access tokens shot: [name, scopes, level, project keys or null for all, age in days]. */
const TOKEN_SAMPLE: Record<
  Lang,
  { tokens: [string, string[], 'READ' | 'WRITE', string[] | null, number][]; newToken: string }
> = {
  en: {
    tokens: [
      ['Sprint report for the steering committee', ['kanop.mcp'], 'READ', ['PAY', 'MOB'], 2],
      ['CI pipeline', ['kanop.api'], 'WRITE', ['OPS'], 20],
      ['MCP client on my laptop', ['kanop.mcp', 'kanop.api'], 'WRITE', null, 41],
    ],
    newToken: 'Burndown dashboard',
  },
  fr: {
    tokens: [
      ['Rapport de sprint pour le comité de pilotage', ['kanop.mcp'], 'READ', ['PAY', 'MOB'], 2],
      ['Pipeline CI', ['kanop.api'], 'WRITE', ['OPS'], 20],
      ['Client MCP sur mon poste', ['kanop.mcp', 'kanop.api'], 'WRITE', null, 41],
    ],
    newToken: 'Tableau du burndown',
  },
};

function tokenSample(lang: Lang): Record<string, unknown>[] {
  const projects = ASSISTANT_SAMPLE[lang].projects as { id: number; pkey: string; name: string }[];
  const day = 86_400_000;
  return TOKEN_SAMPLE[lang].tokens.map(([name, scopes, level, keys, age], index) => ({
    id: index + 1,
    name,
    scopes,
    level,
    projects:
      keys &&
      projects
        .filter((project) => keys.includes(project.pkey))
        .map(({ id, pkey, name }) => ({ id, pkey, name, archived: false })),
    createdAt: new Date(Date.now() - age * day).toISOString(),
    expiresAt: new Date(Date.now() + (90 - age) * day).toISOString(),
    lastUsedAt: age > 2 ? new Date(Date.now() - day).toISOString() : null,
    revoked: false,
  }));
}

function assistantProject(id: number, name: string, pkey: string): Record<string, unknown> {
  return {
    id,
    pkey,
    name,
    privateProject: true,
    archived: false,
    type: 'SCRUM',
    myRoles: ['PRODUCT_OWNER'],
    team: { id: 1, name: 'Team' },
  };
}

/** A developer's tasks in two running sprints, for "My tasks": [name, state, blocked]. */
const MY_TASKS_SAMPLE: Record<
  Lang,
  {
    projects: {
      name: string;
      pkey: string;
      story: string;
      tasks: [string, 'TODO' | 'IN_PROGRESS' | 'DONE', boolean][];
    }[];
  }
> = {
  en: {
    projects: [
      {
        name: 'Webshop',
        pkey: 'SHOP',
        story: 'Pay by card at checkout',
        tasks: [
          ['Write the card form', 'IN_PROGRESS', false],
          ['Call the payment provider sandbox', 'TODO', true],
          ['Show the fee before paying', 'DONE', false],
          ['Translate the receipt email', 'TODO', false],
        ],
      },
      {
        name: 'Mobile app',
        pkey: 'MOBI',
        story: 'Sign in with a passkey',
        tasks: [['Review the passkey prompt', 'TODO', false]],
      },
    ],
  },
  fr: {
    projects: [
      {
        name: 'Boutique en ligne',
        pkey: 'BOUT',
        story: 'Payer par carte à la commande',
        tasks: [
          ['Écrire le formulaire de carte', 'IN_PROGRESS', false],
          ['Appeler le bac à sable du prestataire', 'TODO', true],
          ['Afficher les frais avant paiement', 'DONE', false],
          ["Traduire l'e-mail de reçu", 'TODO', false],
        ],
      },
      {
        name: 'Application mobile',
        pkey: 'APPM',
        story: "Se connecter avec une clé d'accès",
        tasks: [["Relire l'invite de clé d'accès", 'TODO', false]],
      },
    ],
  },
};

const PEOPLE: Person[] = [
  { key: 'po', firstName: 'Claire', lastName: 'Martin', role: 'PRODUCT_OWNER' },
  { key: 'sm', firstName: 'Julien', lastName: 'Moreau', role: 'SCRUM_MASTER' },
  { key: 'dev1', firstName: 'Sofia', lastName: 'Almeida', role: 'TEAM_MEMBER' },
  { key: 'dev2', firstName: 'Daniel', lastName: 'Okafor', role: 'TEAM_MEMBER' },
  { key: 'sh', firstName: 'Hannah', lastName: 'Weber', role: 'STAKEHOLDER' },
];

type Team = Record<Person['key'], { user: TestUser; api: Api }>;

interface StorySeed {
  name: string;
  feature: number;
  effort?: number;
  type?: 'USER_STORY' | 'DEFECT' | 'TECHNICAL';
  /** The story's own colour, as a team convention. */
  color?: string;
  /** Name, hours and, for a task with its own colour, the colour. */
  tasks?: [string, number, string?][];
}

interface Dataset {
  project: { name: string; pkey: string; description: string };
  features: [string, string][];
  release: string;
  goals: [string, string];
  done: StorySeed[];
  current: StorySeed[];
  next: StorySeed[];
  backlog: StorySeed[];
  sandbox: StorySeed[];
  urgent: string;
  recurrent: string;
  comments: [Person['key'], string][];
  branding: { productName: string; brandColor: string; loginMessage: string };
  kanban: {
    project: { name: string; pkey: string; description: string };
    finished: string[];
    /** Stories on the Kanban board, per column category. */
    board: [string, 'TODO' | 'IN_PROGRESS' | 'DONE'][];
  };
}

const DATA: Record<Lang, Dataset> = {
  en: {
    project: {
      name: 'Payments',
      pkey: 'PAY',
      description: 'Checkout, card and SEPA payments for the online shop.',
    },
    features: [
      ['Card payments', '#2563eb'],
      ['SEPA transfers', '#16a34a'],
      ['Refunds', '#ea580c'],
      ['Fraud checks', '#9333ea'],
    ],
    release: 'Checkout 1.0',
    goals: ['Pay by card end to end', 'SEPA transfers and first refunds'],
    done: [
      {
        name: 'Pay an order by card',
        feature: 0,
        effort: 8,
        tasks: [
          ['Card form', 6],
          ['PSP client', 8],
          ['Order status update', 4],
        ],
      },
      {
        name: 'Save a card for later',
        feature: 0,
        effort: 5,
        tasks: [
          ['Tokenize the card', 5],
          ['Saved cards list', 3],
        ],
      },
      { name: '3-D Secure challenge', feature: 3, effort: 3, tasks: [['Challenge redirect', 4]] },
    ],
    current: [
      {
        name: 'Pay by SEPA transfer',
        feature: 1,
        effort: 8,
        tasks: [
          ['IBAN validation', 3],
          ['Mandate PDF', 5, '#ec4899'],
          ['Bank callback', 6],
        ],
      },
      {
        name: 'Refund a full order',
        feature: 2,
        effort: 5,
        tasks: [
          ['Refund API call', 4],
          ['Refund email', 2],
          ['Back office button', 3, '#ec4899'],
        ],
      },
      {
        name: 'Card declined message is unclear',
        feature: 0,
        effort: 2,
        type: 'DEFECT',
        tasks: [
          ['Map PSP error codes', 2],
          ['Copy review', 1],
        ],
      },
      {
        name: 'Velocity check on card attempts',
        feature: 3,
        effort: 3,
        tasks: [
          ['Attempt counter', 3],
          ['Block rule', 2],
        ],
      },
    ],
    next: [{ name: 'Partial refund', feature: 2, effort: 5 }],
    backlog: [
      { name: 'Refund to a different card', feature: 2, effort: 3 },
      { name: 'SEPA direct debit for subscriptions', feature: 1, effort: 13 },
      { name: 'Risk score per order', feature: 3, effort: 8 },
      { name: 'Upgrade PSP SDK to v5', feature: 0, effort: 2, type: 'TECHNICAL', color: '#ec4899' },
    ],
    sandbox: [
      { name: 'Apple Pay and Google Pay', feature: 0 },
      { name: 'Export refunds to accounting', feature: 2 },
    ],
    urgent: 'Hotfix: duplicate charge on retry',
    recurrent: 'Weekly PSP reconciliation',
    comments: [
      ['sh', 'Finance needs the mandate reference on the PDF, can we add it?'],
      ['po', 'Yes, added to the acceptance tests. Format is PAY-<order id>.'],
      ['dev1', 'Bank sandbox callbacks work. Production certificate is requested.'],
    ],
    branding: {
      productName: 'Acme Payments',
      brandColor: '#0a7d4f',
      loginMessage: 'Sign in with your company account.\nQuestions: it-help@example.org',
    },
    kanban: {
      board: [
        ['Reset a customer password from the admin page', 'TODO'],
        ['Explain the VAT line on the invoice', 'TODO'],
        ['Duplicate charge on order 4417', 'IN_PROGRESS'],
        ['Card refused at checkout for Belgian customers', 'IN_PROGRESS'],
        ['Refund request stuck in review', 'DONE'],
      ],
      project: {
        name: 'Support desk',
        pkey: 'SUP',
        description: 'Customer requests handled as they come.',
      },
      finished: [
        'Refund request stuck in review',
        'Export the March invoices',
        'Card declined for Italian banks',
        'Reset two-factor for a merchant',
        'Wrong VAT on credit notes',
        'Slow payout report',
        'Duplicate SEPA mandate',
        'Translate the receipt e-mail',
        'Webhook retries after outage',
        'Close dormant merchant accounts',
        'Chargeback evidence upload',
        'Update the fee schedule page',
      ],
    },
  },
  fr: {
    project: {
      name: 'Paiements',
      pkey: 'PAI',
      description: 'Paiement par carte et virement SEPA de la boutique en ligne.',
    },
    features: [
      ['Paiement par carte', '#2563eb'],
      ['Virements SEPA', '#16a34a'],
      ['Remboursements', '#ea580c'],
      ['Contrôle de fraude', '#9333ea'],
    ],
    release: 'Checkout 1.0',
    goals: ['Paiement par carte de bout en bout', 'Virements SEPA et premiers remboursements'],
    done: [
      {
        name: 'Payer une commande par carte',
        feature: 0,
        effort: 8,
        tasks: [
          ['Formulaire carte', 6],
          ['Client PSP', 8],
          ['Mise à jour du statut', 4],
        ],
      },
      {
        name: 'Enregistrer une carte',
        feature: 0,
        effort: 5,
        tasks: [
          ['Tokeniser la carte', 5],
          ['Liste des cartes', 3],
        ],
      },
      {
        name: 'Authentification 3-D Secure',
        feature: 3,
        effort: 3,
        tasks: [['Redirection 3-D Secure', 4]],
      },
    ],
    current: [
      {
        name: 'Payer par virement SEPA',
        feature: 1,
        effort: 8,
        tasks: [
          ['Validation IBAN', 3],
          ['PDF du mandat', 5, '#ec4899'],
          ['Retour de la banque', 6],
        ],
      },
      {
        name: 'Rembourser une commande',
        feature: 2,
        effort: 5,
        tasks: [
          ['Appel API de remboursement', 4],
          ['Mail de remboursement', 2],
          ['Bouton back-office', 3, '#ec4899'],
        ],
      },
      {
        name: 'Message de refus de carte peu clair',
        feature: 0,
        effort: 2,
        type: 'DEFECT',
        tasks: [
          ['Codes erreur PSP', 2],
          ['Relecture des textes', 1],
        ],
      },
      {
        name: 'Limite de tentatives par carte',
        feature: 3,
        effort: 3,
        tasks: [
          ['Compteur de tentatives', 3],
          ['Règle de blocage', 2],
        ],
      },
    ],
    next: [{ name: 'Remboursement partiel', feature: 2, effort: 5 }],
    backlog: [
      { name: 'Rembourser sur une autre carte', feature: 2, effort: 3 },
      { name: 'Prélèvement SEPA des abonnements', feature: 1, effort: 13 },
      { name: 'Score de risque par commande', feature: 3, effort: 8 },
      {
        name: 'Passer le SDK PSP en v5',
        feature: 0,
        effort: 2,
        type: 'TECHNICAL',
        color: '#ec4899',
      },
    ],
    sandbox: [
      { name: 'Apple Pay et Google Pay', feature: 0 },
      { name: 'Export des remboursements en compta', feature: 2 },
    ],
    urgent: 'Correctif : double débit en cas de nouvel essai',
    recurrent: 'Rapprochement PSP hebdomadaire',
    comments: [
      ['sh', 'La compta a besoin de la référence du mandat sur le PDF, possible ?'],
      ['po', 'Oui, ajouté aux tests d’acceptation. Format PAI-<numéro de commande>.'],
      [
        'dev1',
        'Les retours de la banque fonctionnent en bac à sable. Le certificat de production est demandé.',
      ],
    ],
    branding: {
      productName: 'Acme Paiements',
      brandColor: '#0a7d4f',
      loginMessage:
        'Connectez-vous avec votre compte d’entreprise.\nQuestions : it-help@example.org',
    },
    kanban: {
      board: [
        ['Réinitialiser le mot de passe d’un client', 'TODO'],
        ['Expliquer la ligne de TVA de la facture', 'TODO'],
        ['Double débit sur la commande 4417', 'IN_PROGRESS'],
        ['Carte refusée au paiement pour les clients belges', 'IN_PROGRESS'],
        ['Remboursement bloqué en revue', 'DONE'],
      ],
      project: {
        name: 'Support client',
        pkey: 'SAV',
        description: 'Demandes clients traitées au fil de l’eau.',
      },
      finished: [
        'Remboursement bloqué en revue',
        'Exporter les factures de mars',
        'Carte refusée par les banques italiennes',
        'Réinitialiser la double authentification',
        'TVA erronée sur les avoirs',
        'Rapport de virements trop lent',
        'Mandat SEPA en double',
        'Traduire l’e-mail de reçu',
        'Relances webhook après la panne',
        'Fermer les comptes marchands inactifs',
        'Dépôt des preuves de rétrofacturation',
        'Mettre à jour la grille tarifaire',
      ],
    },
  },
};

const BRAND_LOGO = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 132 32" width="132" height="32">' +
    '<rect width="32" height="32" rx="6" fill="#0a7d4f"/>' +
    '<text x="40" y="23" font-family="sans-serif" font-size="18" fill="#ffffff">Acme</text></svg>',
);

/** The public read and the administrator set-up of a branding folder, with its logo. */
async function answerBranding(page: Page, settings: Dataset['branding']): Promise<void> {
  const branding = (base: string) => ({
    ...settings,
    logoDark: { url: `${base}logo-dark?v=docs`, version: 'docs', mediaType: 'image/svg+xml' },
    logoLight: null,
    favicon: null,
  });
  const fromFile = (file: string) => ({ source: 'FILE', file, error: null });
  await page.route('**/api/v1/branding', (route) =>
    route.fulfill({ json: branding('/api/v1/branding/assets/') }),
  );
  await page.route('**/api/v1/admin/branding', (route) =>
    route.fulfill({
      json: {
        folder: '/etc/kanop/branding',
        folderError: null,
        branding: branding('/api/v1/admin/branding/assets/'),
        items: {
          productName: fromFile('branding.json'),
          brandColor: fromFile('branding.json'),
          loginMessage: fromFile('branding.json'),
          logoDark: fromFile('logo-dark.svg'),
          logoLight: { source: 'DEFAULT', file: null, error: null },
          favicon: { source: 'DEFAULT', file: null, error: null },
        },
        ignoredKeys: [],
      },
    }),
  );
  await page.route('**/branding/assets/logo-dark*', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: BRAND_LOGO }),
  );
}

/** The project with the planning poker app on, and one vote on the story: round 1 revealed, round 2 voting
 * (seen by a developer who played 5) or revealed (seen by the Product Owner). */
async function answerPoker(
  page: Page,
  projectId: number,
  storyId: number,
  team: Team,
  voting: boolean,
): Promise<void> {
  await page.route(`**/api/v1/projects/${projectId}`, async (route) => {
    const response = await route.fetch();
    const project = await response.json();
    await route.fulfill({
      response,
      json: { ...project, apps: [...project.apps, { id: 'planning-poker', active: true }] },
    });
  });
  const voter = (key: Person['key']) => {
    const { id, username, firstName, lastName } = team[key].user;
    return { id, username, firstName, lastName, photoUrl: null };
  };
  const card = (key: Person['key'], value: string | null) => ({
    voter: voter(key),
    card: value,
    votedAt: '2026-11-20T10:00:00Z',
  });
  const first = {
    number: 1,
    state: 'REVEALED',
    revealedAt: '2026-11-20T10:05:00Z',
    votes: [card('sm', '3'), card('dev1', '8'), card('dev2', '3')],
  };
  const second = voting
    ? {
        number: 2,
        state: 'VOTING',
        revealedAt: null,
        votes: [card('dev1', null), card('sm', null)],
      }
    : {
        number: 2,
        state: 'REVEALED',
        revealedAt: '2026-11-20T10:12:00Z',
        votes: [card('dev1', '5'), card('sm', '5'), card('dev2', '3')],
      };
  const vote = {
    id: 1,
    projectId,
    storyId,
    storyUid: 1,
    storyName: '',
    state: 'OPEN',
    scale: 'FIBONACCI',
    cards: ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?'],
    voters: [voter('sm'), voter('dev1'), voter('dev2')],
    round: 2,
    roundState: second.state,
    rounds: [first, second],
    myCard: voting ? '5' : null,
    estimate: null,
    openedBy: voter('po'),
    openedAt: '2026-11-20T10:00:00Z',
    closedBy: null,
    closedAt: null,
    updatedAt: '2026-11-20T10:12:00Z',
  };
  await page.route(`**/api/v1/projects/${projectId}/poker-votes?*`, (route) =>
    route.fulfill({ json: [vote] }),
  );
}

function sampleAuditEvents(lang: Lang) {
  const user = (key: Person['key']) => {
    const person = PEOPLE.find((p) => p.key === key)!;
    return `${person.firstName}.${person.lastName}.${lang}`.toLowerCase();
  };
  const event = (
    id: number,
    minute: number,
    actorName: string | null,
    action: string,
    outcome: 'SUCCESS' | 'FAILURE',
    target: [string, string] | null,
    detail: string | null,
  ) => ({
    id,
    occurredAt: `2026-11-20T09:${String(minute).padStart(2, '0')}:00Z`,
    actorId: actorName ? id : null,
    actorName,
    action,
    outcome,
    targetType: target?.[0] ?? null,
    targetId: target ? 10 + id : null,
    targetLabel: target?.[1] ?? null,
    detail,
    ipAddress: actorName === 'admin' ? '192.0.2.10' : '203.0.113.24',
  });
  return [
    event(
      7,
      42,
      'admin',
      'PROJECT_MEMBER_SET',
      'SUCCESS',
      ['PROJECT', 'PAY'],
      `${user('sh')}: [STAKEHOLDER]`,
    ),
    event(6, 38, 'admin', 'USER_CREATED', 'SUCCESS', ['USER', user('sh')], null),
    event(
      5,
      31,
      user('dev1'),
      'TOKEN_CREATED',
      'SUCCESS',
      ['TOKEN', 'laptop'],
      'scopes: kanop.api, 30 days',
    ),
    event(4, 30, user('dev1'), 'SIGN_IN', 'SUCCESS', null, 'password'),
    event(3, 29, user('dev1'), 'SIGN_IN', 'FAILURE', null, 'password: BAD_CREDENTIALS'),
    event(2, 12, 'admin', 'USER_DISABLED', 'SUCCESS', ['USER', 'former.contractor'], null),
    event(1, 5, 'admin', 'SIGN_IN', 'SUCCESS', null, 'sso'),
  ];
}

async function registerTeam(newApi: () => Promise<Api>, admin: Api, lang: Lang): Promise<Team> {
  const team = {} as Team;
  for (const person of PEOPLE) {
    const registered = await createUser(newApi, admin, {
      username: `${person.firstName}.${person.lastName}.${lang}`.toLowerCase(),
      email: `${person.firstName}.${person.lastName}.${lang}@example.org`.toLowerCase(),
      password: randomPassword(),
      firstName: person.firstName,
      lastName: person.lastName,
    });
    await registered.api.put('/api/v1/me/preferences', {
      emailNotifications: true,
      language: lang,
    });
    team[person.key] = registered;
  }
  return team;
}

interface Seeded {
  project: TestProject;
  storyWithComments: number;
  currentSprint: number;
  releaseId: number;
}

async function seed(team: Team, data: Dataset): Promise<Seeded> {
  const po = team.po.api;
  const sm = team.sm.api;
  const created = await po.post<{ id: number }>('/api/v1/projects', {
    ...data.project,
    startDate: addDays(-30),
    privateProject: true,
    planningPoker: 'FIBONACCI',
  });
  const project: TestProject = { id: created.id, pkey: data.project.pkey, name: data.project.name };
  const id = project.id;
  for (const person of PEOPLE.filter((p) => p.key !== 'po')) {
    await po.setRoles(id, team[person.key].user.id, [person.role]);
  }

  const features: { id: number }[] = [];
  for (const [name, color] of data.features) {
    features.push(
      await po.post<{ id: number }>(`/api/v1/projects/${id}/features`, {
        name,
        description: '',
        notes: '',
        color,
        businessValue: 0,
        type: 'FUNCTIONAL',
      }),
    );
  }

  const createStory = async (seedStory: StorySeed, ready: boolean, author = po) => {
    const story = await author.post<{ id: number; uid: number }>(`/api/v1/projects/${id}/stories`, {
      name: seedStory.name,
      type: seedStory.type ?? 'USER_STORY',
      description: '',
      notes: '',
      businessValue: 0,
      featureId: features[seedStory.feature].id,
      dependsOnId: null,
      ...(seedStory.color ? { color: seedStory.color } : {}),
    });
    if (ready) {
      await po.acceptStory(id, story.id);
      await po.estimateStory(id, story.id, seedStory.effort ?? 3);
    }
    return story;
  };

  const release = await sm.createRelease(id, {
    name: data.release,
    startDate: addDays(-20),
    endDate: addDays(47),
  });
  const done = await sm.createSprint(id, release.id, {
    goal: data.goals[0],
    startDate: addDays(-20),
    endDate: addDays(-7),
  });
  const current = await sm.createSprint(id, release.id, {
    goal: data.goals[1],
    startDate: addDays(-6),
    endDate: addDays(7),
  });
  const later = await sm.generateSprints(id, release.id, 14);

  const plannedTasks = async (seedStory: StorySeed, sprintId: number) => {
    const story = await createStory(seedStory, true);
    await sm.planStory(id, story.id, sprintId);
    const tasks = [];
    for (const [name, hours, color] of seedStory.tasks ?? []) {
      tasks.push(await sm.createStoryTask(id, story.id, { name, estimation: hours, color }));
    }
    return { story, tasks };
  };

  // Finishing the last task of a story may already mark the story done.
  const finish = async (storyId: number) => {
    const story = await po.get<{ state: string }>(`/api/v1/projects/${id}/stories/${storyId}`);
    if (story.state !== 'DONE') {
      await po.doneStory(id, storyId);
    }
  };

  const finished = [];
  for (const seedStory of data.done) {
    finished.push(await plannedTasks(seedStory, done.id));
  }
  await sm.activateSprint(id, done.id);
  for (const { story, tasks } of finished) {
    for (const task of tasks) {
      await team.dev1.api.setTaskState(id, task.id, 'DONE');
    }
    await finish(story.id);
  }
  await sm.closeSprint(id, done.id);

  const running = [];
  for (const seedStory of data.current) {
    running.push(await plannedTasks(seedStory, current.id));
  }
  const urgent = await sm.createSprintTask(id, current.id, 'URGENT', {
    name: data.urgent,
    estimation: 3,
  });
  await sm.createSprintTask(id, current.id, 'RECURRENT', { name: data.recurrent, estimation: 2 });
  await sm.activateSprint(id, current.id);

  const [sepa, refund, defect, velocity] = running;
  const dev1 = team.dev1.api;
  const dev2 = team.dev2.api;
  await dev1.setTaskState(id, sepa.tasks[0].id, 'DONE');
  await dev1.setTaskState(id, sepa.tasks[1].id, 'IN_PROGRESS');
  await dev1.put(`/api/v1/projects/${id}/tasks/${sepa.tasks[1].id}/estimation`, { estimation: 2 });
  await dev2.takeTask(id, sepa.tasks[2].id);
  await dev2.put(`/api/v1/projects/${id}/tasks/${sepa.tasks[2].id}/blocked`, { blocked: true });
  await dev2.setTaskState(id, refund.tasks[0].id, 'IN_PROGRESS');
  await dev2.put(`/api/v1/projects/${id}/tasks/${refund.tasks[0].id}/estimation`, {
    estimation: 1.5,
  });
  await dev1.setTaskState(id, defect.tasks[0].id, 'DONE');
  await dev1.setTaskState(id, defect.tasks[1].id, 'DONE');
  await finish(defect.story.id);
  await dev2.setTaskState(id, velocity.tasks[0].id, 'IN_PROGRESS');
  await dev1.setTaskState(id, urgent.id, 'IN_PROGRESS');

  for (const seedStory of data.next) {
    const story = await createStory(seedStory, true);
    await sm.planStory(id, story.id, later[0].id);
  }
  for (const seedStory of data.backlog) {
    await createStory(seedStory, true);
  }
  for (const seedStory of data.sandbox) {
    await createStory(seedStory, false, team.sh.api);
  }

  for (const [author, body] of data.comments) {
    await team[author].api.post(`/api/v1/projects/${id}/stories/${sepa.story.id}/comments`, {
      body,
    });
  }
  await team.sm.api.put(`/api/v1/projects/${id}/stories/${sepa.story.id}/follow`);

  return {
    project,
    storyWithComments: sepa.story.id,
    currentSprint: current.id,
    releaseId: release.id,
  };
}

// Kanban metrics come from weeks of story moves, which a run cannot wait for: the reports page is
// shown with a sample answer computed here as the server does (12 weeks up to today, nearest-rank
// median and 85th percentile of the cycle times in days).
const SAMPLE_THROUGHPUT = [1, 1, 0, 2, 1, 1, 0, 1, 2, 1, 1, 1];
const SAMPLE_CYCLE_DAYS = [2.5, 4, 1.5, 6, 3, 2, 8.5, 3.5, 5, 2, 4.5, 3];

function nearestRank(values: number[], percent: number): number | null {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.max(1, Math.ceil((percent * sorted.length) / 100)) - 1] : null;
}

function sampleKanbanMetrics(names: string[]) {
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  const today = new Date();
  today.setUTCHours(10, 0, 0, 0);
  const firstMonday = new Date(today);
  firstMonday.setUTCDate(today.getUTCDate() - ((today.getUTCDay() + 6) % 7) - 7 * 11);
  const stories = [];
  const weeks = [];
  for (const [week, count] of SAMPLE_THROUGHPUT.entries()) {
    const weekStart = new Date(firstMonday);
    weekStart.setUTCDate(firstMonday.getUTCDate() + 7 * week);
    const cycles: number[] = [];
    for (let item = 0; item < count; item++) {
      const index = stories.length;
      const done = new Date(weekStart);
      done.setUTCDate(weekStart.getUTCDate() + 1 + 2 * item);
      const doneAt = done > today ? today : done;
      const cycleTime = SAMPLE_CYCLE_DAYS[index % SAMPLE_CYCLE_DAYS.length];
      cycles.push(cycleTime);
      stories.push({
        storyId: 900_000 + index,
        uid: index + 1,
        name: names[index % names.length],
        inProgressAt: new Date(doneAt.getTime() - cycleTime * 86_400_000).toISOString(),
        doneAt: doneAt.toISOString(),
        cycleTime,
      });
    }
    weeks.push({
      weekStart: iso(weekStart),
      throughput: count,
      cycleTimeMedian: nearestRank(cycles, 50),
      cycleTimeP85: nearestRank(cycles, 85),
    });
  }
  const all = stories.map((story) => story.cycleTime);
  return {
    from: iso(firstMonday),
    to: iso(today),
    throughput: stories.length,
    cycleTimeMedian: nearestRank(all, 50),
    cycleTimeP85: nearestRank(all, 85),
    weeks,
    stories,
  };
}

const RETRO_CARDS: Record<Lang, [string, string, number, boolean][]> = {
  en: [
    ['keep', 'Pairing on the payment reviews', 3, true],
    ['keep', 'Demo every Friday with the bank', 2, false],
    ['improve', 'Stand-ups run past 15 minutes', 4, false],
    ['improve', 'CI takes 25 minutes on the main branch', 2, true],
    ['ideas', 'A shared checklist for the SEPA release', 1, false],
  ],
  fr: [
    ['keep', 'Le binômage sur les revues des paiements', 3, true],
    ['keep', 'La démo du vendredi avec la banque', 2, false],
    ['improve', 'Les points quotidiens dépassent 15 minutes', 4, false],
    ['improve', "L'intégration continue prend 25 minutes sur la branche principale", 2, true],
    ['ideas', 'Une check-list partagée pour la mise en production SEPA', 1, false],
  ],
};

const RETRO_ACTION: Record<Lang, string> = {
  en: 'Cache the build dependencies',
  fr: 'Mettre en cache les dépendances du build',
};

/** A project with its retrospective app on and an open board, as the server would answer. */
async function answerRetrospective(page: Page, projectId: number, sprintId: number, lang: Lang) {
  await page.route(`**/api/v1/projects/${projectId}`, async (route) => {
    const response = await route.fetch();
    const project = await response.json();
    await route.fulfill({
      response,
      json: { ...project, apps: [{ id: 'retrospective', active: true }] },
    });
  });
  const cards = RETRO_CARDS[lang].map(([column, text, votes, voted], index) => ({
    id: index + 1,
    column,
    text,
    votes,
    voted,
    mine: index === 0,
    canEdit: index === 0,
    canDelete: true,
    edited: false,
    action:
      index === 3
        ? { kind: 'TASK', id: 1, uid: 14, name: RETRO_ACTION[lang], sprintId: sprintId + 1 }
        : null,
  }));
  const board = {
    id: 1,
    sprintId,
    template: 'KEEP_IMPROVE_IDEAS',
    state: 'OPEN',
    columns: ['keep', 'improve', 'ideas'],
    votesPerMember: 3,
    votesLeft: 1,
    canContribute: true,
    canManage: true,
    openedBy: null,
    openedAt: '2026-11-20T10:00:00Z',
    closedBy: null,
    closedAt: null,
    cards,
  };
  await page.route(`**/api/v1/projects/${projectId}/retrospectives?*`, (route) =>
    route.fulfill({
      json: [{ id: 1, sprintId, template: board.template, state: 'OPEN', cardCount: 5 }],
    }),
  );
  await page.route(`**/api/v1/projects/${projectId}/retrospectives/1`, (route) =>
    route.fulfill({ json: board }),
  );
}

/** The documentation tree of the docs tab: title and the index of the parent page, the open page last. */
const DOC_PAGES: Record<Lang, [string, number | null][]> = {
  en: [
    ['Product overview', null],
    ['Architecture', null],
    ['Payment flow', 1],
    ['Refunds and disputes', 1],
    ['Release checklist', null],
    ['Card provider integration', 1],
  ],
  fr: [
    ['Présentation du produit', null],
    ['Architecture', null],
    ['Parcours de paiement', 1],
    ['Remboursements et litiges', 1],
    ['Check-list de livraison', null],
    ['Intégration du prestataire de cartes', 1],
  ],
};

/** Body of the open page of the docs shots, so that they show a written page and its editor. */
const DOC_BODY: Record<Lang, string> = {
  en: [
    '## Scope',
    '',
    "Card payments go through the provider's hosted fields: card numbers never reach our servers.",
    '',
    '- Authorise on checkout, capture on shipping',
    '- Refunds from the back office, up to 90 days',
    '- 3-D Secure for every card issued in Europe',
    '',
    '## Status codes',
    '',
    '| Provider | Kanop | Meaning |',
    '| --- | --- | --- |',
    '| `AUTHORISED` | Paid | The bank accepted the payment |',
    '| `REFUSED` | Failed | The customer is asked for another card |',
  ].join('\n'),
  fr: [
    '## Périmètre',
    '',
    'Les paiements par carte passent par les champs hébergés du prestataire : les numéros de carte ne touchent jamais nos serveurs.',
    '',
    "- Autorisation à la commande, capture à l'expédition",
    "- Remboursements depuis le back-office, jusqu'à 90 jours",
    '- 3-D Secure pour toute carte émise en Europe',
    '',
    '## Codes de statut',
    '',
    '| Prestataire | Kanop | Signification |',
    '| --- | --- | --- |',
    '| `AUTHORISED` | Payé | La banque a accepté le paiement |',
    '| `REFUSED` | Échoué | Le client doit donner une autre carte |',
  ].join('\n'),
};

/** A page with a flowchart, under "Release checklist" so that the other docs shots keep their tree. */
const DIAGRAM_PAGE: Record<Lang, { title: string; body: string }> = {
  en: {
    title: 'Payment states',
    body: [
      'A payment moves through these states; the provider calls us back at each step.',
      '',
      '```mermaid',
      'flowchart LR',
      '  Created[Created] --> Authorised{Authorised?}',
      '  Authorised -- yes --> Captured[Captured on shipping]',
      '  Authorised -- no --> Failed[Failed]',
      '  Captured --> Refunded[Refunded]',
      '```',
    ].join('\n'),
  },
  fr: {
    title: 'États du paiement',
    body: [
      'Un paiement passe par ces états ; le prestataire nous rappelle à chaque étape.',
      '',
      '```mermaid',
      'flowchart LR',
      '  Created[Créé] --> Authorised{Autorisé ?}',
      "  Authorised -- oui --> Captured[Capturé à l'expédition]",
      '  Authorised -- non --> Failed[Échoué]',
      '  Captured --> Refunded[Remboursé]',
      '```',
    ].join('\n'),
  },
};

/** A page discussed by a stakeholder and a developer, for the comments shot. */
/** A documentation space outside the projects: its pages, the open one last, and its members. */
const SPACE_SAMPLE: Record<
  Lang,
  { key: string; name: string; pages: string[]; body: string; members: [Person['key'], string][] }
> = {
  en: {
    key: 'HANDBOOK',
    name: 'Engineering handbook',
    pages: ['Onboarding', 'Code review', 'On-call', 'Release checklist'],
    body: [
      'Every release goes through these steps, in this order.',
      '',
      '## Before the release',
      '',
      '- The changelog lists every user-visible change.',
      '- The upgrade notes say what an administrator must do.',
      '',
      '## After the release',
      '',
      'Announce it in the team channel and close the milestone.',
    ].join('\n'),
    members: [
      ['sm', 'WRITER'],
      ['dev1', 'WRITER'],
      ['dev2', 'READER'],
    ],
  },
  fr: {
    key: 'MANUEL',
    name: "Manuel de l'équipe",
    pages: ['Arrivée dans l’équipe', 'Revue de code', 'Astreinte', 'Liste de livraison'],
    body: [
      'Chaque livraison passe par ces étapes, dans cet ordre.',
      '',
      '## Avant la livraison',
      '',
      '- Le journal des modifications liste chaque changement visible.',
      '- Les notes de mise à jour disent ce que l’administrateur doit faire.',
      '',
      '## Après la livraison',
      '',
      'Annoncez-la sur le canal de l’équipe et fermez le jalon.',
    ].join('\n'),
    members: [
      ['sm', 'WRITER'],
      ['dev1', 'WRITER'],
      ['dev2', 'READER'],
    ],
  },
};

const COMMENTED_PAGE: Record<
  Lang,
  { title: string; body: string; comments: [Person['key'], string][] }
> = {
  en: {
    title: 'Refund policy',
    body: [
      '## Who can refund',
      '',
      'Support refunds up to 200 EUR from the back office; above that, the finance team approves.',
      '',
      '- Full refunds within 30 days',
      '- Partial refunds for damaged items, with a photo',
    ].join('\n'),
    comments: [
      ['sh', 'Do partial refunds also apply to digital goods?\nCustomers ask about it every week.'],
      [
        'dev1',
        'Not yet: the provider only supports them for shipped orders. I added a note to the refund story.',
      ],
    ],
  },
  fr: {
    title: 'Politique de remboursement',
    body: [
      '## Qui peut rembourser',
      '',
      "Le support rembourse jusqu'à 200 EUR depuis le back-office ; au-delà, l'équipe finance valide.",
      '',
      '- Remboursement total sous 30 jours',
      '- Remboursement partiel pour un article abîmé, avec une photo',
    ].join('\n'),
    comments: [
      [
        'sh',
        'Le remboursement partiel vaut-il aussi pour les produits numériques ?\nLes clients le demandent chaque semaine.',
      ],
      [
        'dev1',
        "Pas encore : le prestataire ne le permet que pour les commandes expédiées. J'ai ajouté une note à la story des remboursements.",
      ],
    ],
  },
};

/** Second version of the open page, saved by the Scrum Master, for the history shot. */
const DOC_BODY_EDIT: Record<Lang, string> = {
  en: `${DOC_BODY.en.replace('up to 90 days', 'up to 120 days')}
| \`CANCELLED\` | Cancelled | The customer left the payment page |`,
  fr: `${DOC_BODY.fr.replace("jusqu'à 90 jours", "jusqu'à 120 jours")}
| \`CANCELLED\` | Annulé | Le client a quitté la page de paiement |`,
};

const ATTACHMENT_SAMPLE: Record<
  Lang,
  { project: string; story: string; files: [string, string][]; sprintFile: string }
> = {
  en: {
    project: 'Payments',
    story: 'Refund a card payment',
    files: [
      ['refund-flow.pdf', 'application/pdf'],
      ['refund-screen.png', 'image/png'],
      ['acquirer-errors.csv', 'text/csv'],
    ],
    sprintFile: 'sprint-review.pdf',
  },
  fr: {
    project: 'Paiements',
    story: 'Rembourser un paiement par carte',
    files: [
      ['parcours-remboursement.pdf', 'application/pdf'],
      ['ecran-remboursement.png', 'image/png'],
      ['erreurs-acquereur.csv', 'text/csv'],
    ],
    sprintFile: 'revue-de-sprint.pdf',
  },
};

/** The export shown in the import preview, one per language. */
const IMPORT_SAMPLE: Record<
  Lang,
  { project: string; pkey: string; copy: string; feature: string; stories: string[] }
> = {
  en: {
    project: 'Mobile banking',
    pkey: 'BANKEN',
    copy: 'Mobile banking (archive 2026)',
    feature: 'Transfers',
    stories: [
      'Send money to a saved contact',
      'Show the fees before a transfer',
      'Cancel a scheduled transfer',
    ],
  },
  fr: {
    project: 'Banque mobile',
    pkey: 'BANKFR',
    copy: 'Banque mobile (archive 2026)',
    feature: 'Virements',
    stories: [
      'Envoyer de l’argent à un contact enregistré',
      'Afficher les frais avant un virement',
      'Annuler un virement programmé',
    ],
  },
};

const outputDir = (lang: Lang, theme: 'light' | 'dark') => {
  const dir = join(
    test.info().project.testDir,
    '..',
    '..',
    'site',
    'src',
    'assets',
    'screenshots',
    lang,
    theme,
  );
  mkdirSync(dir, { recursive: true });
  return dir;
};

async function openContext(
  browser: Browser,
  api: Api,
  lang: Lang,
  options: { width?: number; dark?: boolean; systemPreferences?: boolean } = {},
) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: options.width ?? 1440, height: 900 },
    locale: lang === 'fr' ? 'fr-FR' : 'en-US',
    colorScheme: options.dark ? 'dark' : 'light',
  });
  // Without stored choices the UI stays on System and resolves the context's locale and colour scheme.
  if (!options.systemPreferences) {
    await context.addInitScript(
      ([language, dark, langKey, themeKey]) => {
        localStorage.setItem(langKey, language);
        localStorage.setItem(themeKey, String(dark));
      },
      [lang, !!options.dark, instanceKey('kn-lang'), instanceKey('kn-theme')] as const,
    );
  }
  await context.addCookies(await api.cookies());
  return context;
}

async function settle(page: Page) {
  await page.waitForLoadState('networkidle');
  await expect(page.locator('main').first()).toBeVisible();
  await expect(page.locator('.kn-skeleton-list')).toHaveCount(0);
  await page.waitForTimeout(600);
}

// Tokens are never revealed by these flows; the mask is a guard if a reveal panel ever shows up.
const secrets = (page: Page): Locator[] => [page.locator('[data-testid^="kn-token-reveal"]')];

const dialogBox = (page: Page): Locator => dialog(page).locator('tui-dialog').first();

/** The page of the attachments shot: a short text around an image attached to it. */
const IMAGE_PAGE: Record<Lang, { title: string; intro: string; alt: string; boxes: string[] }> = {
  en: {
    title: 'Architecture',
    intro: 'The web shop never sees card numbers: the payment provider collects them.',
    alt: 'Web shop, Payments API and payment provider',
    boxes: ['Web shop', 'Payments API', 'Payment provider'],
  },
  fr: {
    title: 'Architecture',
    intro:
      'La boutique ne voit jamais les numéros de carte : le prestataire de paiement les collecte.',
    alt: 'Boutique, API Paiements et prestataire de paiement',
    boxes: ['Boutique', 'API Paiements', 'Prestataire'],
  },
};

/** A small diagram drawn in the browser: three boxes joined by arrows, as a PNG. */
async function boxesPng(browser: Browser, boxes: string[]): Promise<Buffer> {
  const page = await browser.newPage();
  const data = await page.evaluate((labels) => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 220;
    const g = canvas.getContext('2d')!;
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.font = '22px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 2;
    labels.forEach((label, i) => {
      const x = 30 + i * 300;
      g.fillStyle = '#e8f0fe';
      g.strokeStyle = '#3b6fd8';
      g.fillRect(x, 60, 240, 100);
      g.strokeRect(x, 60, 240, 100);
      g.fillStyle = '#1b1f24';
      g.fillText(label, x + 120, 110);
      if (i < labels.length - 1) {
        g.strokeStyle = '#5f6b7a';
        g.beginPath();
        g.moveTo(x + 245, 110);
        g.lineTo(x + 295, 110);
        g.stroke();
        g.beginPath();
        g.moveTo(x + 295, 110);
        g.lineTo(x + 283, 102);
        g.lineTo(x + 283, 118);
        g.closePath();
        g.fillStyle = '#5f6b7a';
        g.fill();
      }
    });
    return canvas.toDataURL('image/png').split(',')[1];
  }, boxes);
  await page.close();
  return Buffer.from(data, 'base64');
}

async function shoot(target: Page | Locator, page: Page, file: string, height?: number) {
  await target.screenshot({
    path: file,
    animations: 'disabled',
    mask: secrets(page),
    clip: height ? { x: 0, y: 0, width: 1440, height } : undefined,
  });
}

/** GitHub issues of the documentation repository, one set per language (the forge holds the team's language). */
const ISSUE_REPOSITORIES: Record<Lang, { path: string; issues: [number, string, string[]][] }> = {
  en: {
    path: 'acme/payments',
    issues: [
      [48, 'Refund button stays disabled after a partial refund', ['bug', 'checkout']],
      [47, 'Export the monthly statement as PDF', ['feature', 'reports']],
      [45, 'Card form loses the cardholder name on a validation error', ['bug']],
      [44, 'Show the fee before confirming a transfer', ['feature', 'ux', 'transfers', 'mobile']],
      [41, 'Translate the payment receipts', ['i18n']],
    ],
  },
  fr: {
    path: 'acme/paiements',
    issues: [
      [
        48,
        'Le bouton Rembourser reste désactivé après un remboursement partiel',
        ['bug', 'paiement'],
      ],
      [47, 'Exporter le relevé mensuel en PDF', ['feature', 'rapports']],
      [45, 'Le formulaire de carte perd le nom du titulaire après une erreur', ['bug']],
      [
        44,
        'Afficher les frais avant de confirmer un virement',
        ['feature', 'ux', 'virements', 'mobile'],
      ],
      [41, 'Traduire les reçus de paiement', ['i18n']],
    ],
  },
};

function githubIssue(path: string, [number, title, labels]: [number, string, string[]]) {
  return {
    id: 7000 + number,
    number,
    title,
    body: null,
    state: 'open',
    labels: labels.map((name) => ({ name })),
    user: { login: 'support-desk' },
    html_url: `https://github.com/${path}/issues/${number}`,
    created_at: '2026-11-10T09:00:00Z',
    updated_at: '2026-11-12T09:00:00Z',
  };
}

/** Answers the documentation repository and its issues for each language. */
function issueAnswer(pathname: string): unknown {
  for (const { path, issues } of Object.values(ISSUE_REPOSITORIES)) {
    if (pathname === `/api/v3/repos/${path}`) {
      return {
        id: 900,
        full_name: path,
        default_branch: 'main',
        html_url: `https://github.com/${path}`,
      };
    }
    if (pathname === `/api/v3/repos/${path}/issues`) {
      return issues.map((issue) => githubIssue(path, issue));
    }
    const one = issues.find(([number]) => pathname === `/api/v3/repos/${path}/issues/${number}`);
    if (one) {
      return githubIssue(path, one);
    }
  }
  return null;
}

/**
 * Answers the forge account lookups (GitHub users, GitLab users by username) for any login, and the issues
 * of the documentation repositories, on 127.0.0.1.
 */
let forge: Server;
let forgeUrl: string;

test.beforeAll(async () => {
  forge = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://stub');
    const issues = issueAnswer(url.pathname);
    if (issues !== null) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(issues));
      return;
    }
    const github = /^\/api\/v3\/users\/([^/]+)$/.exec(url.pathname);
    const gitlab = url.pathname === '/api/v4/users' ? url.searchParams.get('username') : null;
    res.writeHead(github || gitlab ? 200 : 404, { 'Content-Type': 'application/json' });
    res.end(
      github
        ? JSON.stringify({ id: 4100, login: github[1] })
        : gitlab
          ? JSON.stringify([{ id: 4200, username: gitlab }])
          : '{}',
    );
  });
  await new Promise<void>((resolve) => forge.listen(0, '127.0.0.1', resolve));
  forgeUrl = `http://127.0.0.1:${(forge.address() as AddressInfo).port}`;
});

test.afterAll(async () => {
  await new Promise((resolve) => forge.close(resolve));
});

test.describe('documentation screenshots', () => {
  test.describe.configure({ timeout: 600_000 });

  for (const lang of ['en', 'fr'] as const) {
    test(`capture ${lang}`, async ({ browser, newApi, adminApi }) => {
      const data = DATA[lang];
      const team = await registerTeam(newApi, adminApi, lang);
      const { project, storyWithComments, currentSprint, releaseId } = await seed(team, data);
      const base = `/projects/${project.id}`;
      const filterNames = {
        en: { shared: 'Defects to fix', own: ['My suggestions', 'Payment stories'] },
        fr: { shared: 'Défauts à corriger', own: ['Mes suggestions', 'Stories de paiement'] },
      }[lang];
      await team.po.api.post(`/api/v1/projects/${project.id}/saved-filters`, {
        name: filterNames.shared,
        shared: true,
        storyType: 'DEFECT',
      });
      for (const name of filterNames.own) {
        await team.po.api.post(`/api/v1/projects/${project.id}/saved-filters`, {
          name,
          search: name.split(' ').at(-1),
        });
      }

      const actorNames = {
        en: ['Customer', 'Shop manager', 'Support agent'],
        fr: ['Client', 'Gérant de boutique', 'Agent du support'],
      }[lang];
      const actorIds: number[] = [];
      for (const name of actorNames) {
        const actor = await team.po.api.post<{ id: number }>(
          `/api/v1/projects/${project.id}/actors`,
          { name },
        );
        actorIds.push(actor.id);
      }
      const storiesToLink = await team.po.api.get<Record<string, unknown>[]>(
        `/api/v1/projects/${project.id}/stories?bucket=BACKLOG`,
      );
      for (const [index, story] of storiesToLink.slice(0, 4).entries()) {
        await team.po.api.put(`/api/v1/projects/${project.id}/stories/${story['id']}`, {
          ...story,
          actorIds: [actorIds[index % 2]],
        });
      }

      const connections = `/api/v1/projects/${project.id}/scm/connections`;
      const github = await team.po.api.post<{ id: number }>(connections, {
        type: 'GITHUB',
        name: 'GitHub',
        baseUrl: forgeUrl,
        webhookSecret: randomPassword(),
      });
      await team.po.api.post(connections, {
        type: 'GITLAB',
        name: lang === 'en' ? 'Internal GitLab' : 'GitLab interne',
        baseUrl: forgeUrl,
        webhookSecret: randomPassword(),
      });
      const linked = await team.dev1.api.put<{ account: { id: number } }>(
        `/api/v1/me/forge-accounts/${github.id}`,
        { login: 'sofia-almeida' },
      );
      await team.po.api.post(
        `${connections}/${github.id}/accounts/${linked.account.id}/confirm`,
        null,
      );
      const issueRepository = await team.po.api.post<{ id: number }>(
        `/api/v1/projects/${project.id}/scm/repositories`,
        { connectionId: github.id, fullPath: ISSUE_REPOSITORIES[lang].path },
      );

      const kanban = await team.po.api.post<{ id: number }>('/api/v1/projects', {
        ...data.kanban.project,
        startDate: addDays(-90),
        privateProject: true,
        planningPoker: 'FIBONACCI',
        type: 'KANBAN',
      });
      for (const [name, category] of data.kanban.board) {
        const story = await team.po.api.post<{ id: number }>(
          `/api/v1/projects/${kanban.id}/stories`,
          { name, type: 'USER_STORY', description: '', notes: '', businessValue: 0 },
        );
        await team.po.api.acceptStory(kanban.id, story.id);
        if (category !== 'TODO') {
          await team.po.api.moveKanbanStory(kanban.id, story.id, category);
        }
      }
      const metrics = sampleKanbanMetrics(data.kanban.finished);
      const docPages: { id: number }[] = [];
      for (const [i, [title, parent]] of DOC_PAGES[lang].entries()) {
        docPages.push(
          await team.po.api.post<{ id: number }>(`/api/v1/projects/${project.id}/docs/pages`, {
            title,
            parentId: parent === null ? null : docPages[parent].id,
            body: i === DOC_PAGES[lang].length - 1 ? DOC_BODY[lang] : '',
          }),
        );
      }
      const openDoc = docPages.at(-1)!;
      await team.sm.api.put(`/api/v1/projects/${project.id}/docs/pages/${openDoc.id}`, {
        title: DOC_PAGES[lang].at(-1)![0],
        body: DOC_BODY_EDIT[lang],
        baseVersion: 1,
      });
      const diagramPage = await team.po.api.post<{ id: number }>(
        `/api/v1/projects/${project.id}/docs/pages`,
        { ...DIAGRAM_PAGE[lang], parentId: docPages[4].id },
      );
      const imageDoc = IMAGE_PAGE[lang];
      const imagePage = await team.po.api.post<{ id: number }>(
        `/api/v1/projects/${project.id}/docs/pages`,
        { title: imageDoc.title, parentId: docPages[4].id },
      );
      const image = await team.po.api.upload<{ id: number }>(
        `/api/v1/projects/${project.id}/docs/pages/${imagePage.id}/attachments`,
        {
          kind: 'IMAGE',
          file: {
            name: 'architecture.png',
            mimeType: 'image/png',
            buffer: await boxesPng(browser, imageDoc.boxes),
          },
        },
      );
      await team.po.api.put(`/api/v1/projects/${project.id}/docs/pages/${imagePage.id}`, {
        title: imageDoc.title,
        body: `${imageDoc.intro}\n\n![${imageDoc.alt}](attachment:${image.id})`,
        baseVersion: 1,
      });

      const spaceSample = SPACE_SAMPLE[lang];
      const space = await adminApi.post<{ id: number }>('/api/v1/doc-spaces', {
        key: spaceSample.key,
        name: spaceSample.name,
      });
      const spaceApi = `/api/v1/doc-spaces/${space.id}`;
      await adminApi.put(`${spaceApi}/members/${team.po.user.id}`, { role: 'MANAGER' });
      for (const [person, role] of spaceSample.members) {
        await adminApi.put(`${spaceApi}/members/${team[person].user.id}`, { role });
      }
      let spacePage = { id: 0 };
      for (const [i, title] of spaceSample.pages.entries()) {
        const last = i === spaceSample.pages.length - 1;
        spacePage = await team.po.api.post<{ id: number }>(`${spaceApi}/pages`, {
          title,
          body: last ? spaceSample.body : '',
        });
      }

      // The site shows `light/name.png` or `dark/name.png` after the reader's theme.
      for (const dark of [false, true]) {
        const dir = outputDir(lang, dark ? 'dark' : 'light');
        const open = (api: Api, options: { width?: number; systemPreferences?: boolean } = {}) =>
          openContext(browser, api, lang, { ...options, dark });
        const shot = async (target: Page | Locator, page: Page, name: string, height?: number) => {
          const body = expect(page.locator('body'));
          await (dark
            ? body.toHaveAttribute('tuitheme', 'dark')
            : body.not.toHaveAttribute('tuitheme'));
          await shoot(target, page, join(dir, `${name}.png`), height);
        };

        const po = await open(team.po.api);
        const page = await po.newPage();

        await page.goto(app(`${base}/backlog`));
        await settle(page);
        await shot(page, page, 'backlog');
        await page.getByTestId('kn-project-backlog-view-all').click();
        await page.getByTestId('kn-saved-filters-button').click();
        await page.getByRole('menuitemradio', { name: filterNames.shared }).click();
        await expect(page.getByTestId('kn-saved-filters-menu')).toHaveCount(0);
        await page.getByTestId('kn-saved-filters-button').click();
        await expect(page.getByTestId('kn-saved-filters-menu')).toBeVisible();
        await settle(page);
        await shot(page, page, 'saved-filters');
        await page.keyboard.press('Escape');
        await page.getByTestId('kn-project-backlog-clear-filters-button').click();
        await page.goto(app(`${base}/settings/actors`));
        await expect(page.getByTestId('kn-actors-list')).toBeVisible();
        await settle(page);
        await shot(page, page, 'actors');
        await page.goto(app(`${base}/backlog`));
        await settle(page);
        await page.getByTestId('kn-project-backlog-view-sandbox').click();
        // The technical story: filled with its pink story colour, the blue feature as its chip.
        const technical = data.backlog.find((story) => story.color)!;
        await page.getByTestId('kn-project-backlog-view-backlog').click();
        await settle(page);
        await shot(
          page.locator('kn-story-note', { hasText: technical.name }),
          page,
          'backlog-story-colour',
        );
        await page.getByTestId('kn-project-backlog-view-sandbox').click();

        // The sidebar folded to its icon rail (the state is the viewer's, put back for the next shots).
        await page.getByTestId('kn-project-sidebar-toggle').click();
        await expect(page.getByTestId('kn-project-sidebar')).toHaveCSS('width', '56px');
        await page.mouse.move(0, 0);
        await shot(page, page, 'sidebar-rail', 520);
        await page.getByTestId('kn-project-sidebar-toggle').click();
        await expect(page.getByTestId('kn-project-sidebar')).toHaveCSS('width', '240px');

        // One issue imported first, so the dialog shows an imported row; its story is deleted after the shot
        // to keep the other screenshots unchanged.
        const [imported] = await team.po.api.post<{ story: { id: number } }[]>(
          `/api/v1/projects/${project.id}/scm/repositories/${issueRepository.id}/issues/import`,
          { numbers: [41] },
        );
        await page.reload();
        await settle(page);
        await page.getByTestId('kn-page-menu-button').click();
        await page.getByTestId('kn-project-backlog-import-issues-button').click();
        await expect(dialog(page).getByTestId('kn-issue-import-issue-41-imported')).toBeVisible();
        await dialog(page).getByTestId('kn-issue-import-issue-48-checkbox').check();
        await dialog(page).getByTestId('kn-issue-import-issue-45-checkbox').check();
        await page.waitForTimeout(600);
        await shot(dialogBox(page), page, 'issue-import');
        await dialog(page).getByTestId('kn-issue-import-cancel-button').click();
        await expect(dialog(page)).toHaveCount(0);
        await team.po.api.delete(`/api/v1/projects/${project.id}/stories/${imported.story.id}`);

        await page.goto(app(`${base}/backlog?story=${storyWithComments}`));
        await expect(page.getByTestId('kn-story-detail')).toBeVisible();
        await settle(page);
        await shot(page, page, 'story-drawer');

        // The colour field: palette swatches first, the hex code only in the Other colour panel.
        await page.getByTestId('kn-story-detail-tab-details').click();
        await page.getByTestId('kn-story-detail-color').scrollIntoViewIfNeeded();
        await page.getByTestId('kn-story-detail-color-other').click();
        await expect(page.getByTestId('kn-story-detail-color-input')).toBeVisible();
        await settle(page);
        await shot(page, page, 'color-picker');
        await page.getByTestId('kn-story-detail-color-other').click();

        await page.goto(app(`${base}/settings/repositories`));
        await settle(page);
        await page.getByTestId('kn-scm-new').click();
        await pickOption(page, 'kn-scm-form-type-select', 'Forgejo');
        await page
          .getByTestId('kn-scm-form-name-input')
          .fill(lang === 'en' ? 'Company Forgejo' : 'Forgejo de l’entreprise');
        await page.getByTestId('kn-scm-form-base-url-input').fill('https://git.example.org');
        await page.getByTestId('kn-scm-form-name-input').focus();
        // Clear of the sticky header, which would cover the top of the form.
        await page
          .getByTestId('kn-scm-connection-form')
          .evaluate((form) => form.scrollIntoView({ block: 'center' }));
        await shot(page.getByTestId('kn-scm-connection-form'), page, 'scm-connection-form');
        await page.goto(app(`${base}/backlog?story=${storyWithComments}`));
        await expect(page.getByTestId('kn-story-detail')).toBeVisible();
        await settle(page);
        await page.getByTestId('kn-story-detail-tab-comments').click();
        await page.getByTestId('kn-comment-thread-input').scrollIntoViewIfNeeded();
        await page.waitForTimeout(300);
        await shot(page, page, 'story-comments');

        await page.goto(app(`${base}/planning`));
        await settle(page);
        await shot(page, page, 'planning');

        await page.goto(app(`${base}/board`));
        await settle(page);
        await page.getByTestId('kn-board-print').click();
        await page.getByTestId('kn-print-choice-all').click();
        await expect(page.getByTestId('kn-print-stories')).toBeVisible();
        await settle(page);
        await shot(page, page, 'print-cards');

        // The release report opens from the planning page.
        await page.goto(app(`${base}/planning`));
        await settle(page);
        await page.getByTestId('kn-report-release-button').click();
        await expect(page.getByTestId('kn-report-release-burnup-chart')).toBeVisible();
        await page.waitForTimeout(600);
        await shot(dialogBox(page), page, 'release-burnup');
        await page.getByTestId('kn-report-release-tab-velocity').click();
        await expect(page.getByTestId('kn-report-release-velocity-bars')).toBeVisible();
        await page.waitForTimeout(600);
        await shot(dialogBox(page), page, 'velocity');
        await page.getByTestId('kn-report-release-tab-parkingLot').click();
        await expect(page.getByTestId('kn-report-release-parking-lot')).toBeVisible();
        await page.waitForTimeout(600);
        await shot(dialogBox(page), page, 'parking-lot');
        await page.getByTestId('kn-report-release-tab-cumulativeFlow').click();
        await expect(page.getByTestId('kn-report-release-cumulative-flow-bars')).toBeVisible();
        await page.waitForTimeout(600);
        await shot(dialogBox(page), page, 'cumulative-flow');
        await page.keyboard.press('Escape');

        await page.getByTestId(`kn-release-${releaseId}-menu`).click();
        await page.getByTestId(`kn-release-${releaseId}-notes`).click();
        await expect(dialog(page).getByTestId('kn-notes-preview')).toBeVisible();
        await page.waitForTimeout(600);
        await shot(dialogBox(page), page, 'generate-notes');
        await page.keyboard.press('Escape');

        await page.goto(app(`${base}/settings/notes-templates`));
        await settle(page);
        await page
          .locator('[data-testid^="kn-notes-template-"][data-testid$="-edit"]')
          .first()
          .click();
        await expect(page.getByTestId('kn-notes-template-form')).toBeVisible();
        await settle(page);
        await shot(page, page, 'notes-templates');

        await page.goto(app(`${base}/reports`));
        await expect(page.getByTestId('kn-scrum-reports-velocity-bars')).toBeVisible();
        await settle(page);
        await shot(page, page, 'project-velocity');

        await page.goto(app(`${base}/features`));
        await settle(page);
        await shot(page, page, 'features');

        await page.goto(app(`${base}/docs/${openDoc.id}`));
        await settle(page);
        await shot(page, page, 'docs');
        await enterWriteMode(page);
        await page
          .getByTestId('kn-doc-page-body')
          .locator('section.kn-md-section-block')
          .nth(1)
          .hover({ position: { x: 40, y: 12 } });
        await settle(page);
        await shot(page, page, 'docs-write-mode');
        await page.mouse.move(0, 0);
        await page.locator('[data-testid^="kn-markdown-section-edit-"]').first().click();
        const sectionEditor = page.locator('[data-testid^="kn-doc-section-editor-"]');
        await sectionEditor.getByTestId('kn-doc-editor-source').press('End');
        await settle(page);
        await shot(page, page, 'docs-section-edit');
        await sectionEditor.getByTestId('kn-doc-section-cancel').click();
        await expect(sectionEditor).toHaveCount(0);
        await page.getByTestId('kn-markdown-section-add-end').click();
        await page
          .getByTestId('kn-doc-section-add-heading')
          .fill(lang === 'fr' ? 'Mise à jour' : 'Upgrade');
        await page
          .getByTestId('kn-doc-editor-source')
          .fill(
            lang === 'fr'
              ? 'Lancez le script de **mise à jour**, puis relancez le service.'
              : 'Run the **upgrade** script, then restart the service.',
          );
        await settle(page);
        await shot(page.getByTestId('kn-doc-section-add-end'), page, 'docs-section-add');
        await page.getByTestId('kn-doc-section-add-heading').fill('');
        await page.getByTestId('kn-doc-editor-source').fill('');
        await page.getByTestId('kn-doc-section-add-cancel').click();
        await expect(page.getByTestId('kn-doc-section-add-end')).toHaveCount(0);
        await openSourceEditor(page);
        await expect(page.getByTestId('kn-doc-editor-tab-write')).toBeVisible();
        await settle(page);
        await shot(page, page, 'docs-editor');
        await page.getByTestId('kn-doc-page-cancel-button').click();

        await page.goto(app(`${base}/docs/${diagramPage.id}`));
        await expect(
          page.getByTestId('kn-doc-page-body').locator('figure.kn-md-diagram > img'),
        ).toHaveJSProperty('complete', true);
        await settle(page);
        await shot(page, page, 'docs-diagram');

        await page.goto(app(`${base}/docs/${imagePage.id}`));
        await expect(page.getByTestId('kn-doc-page-body').locator('img')).toHaveJSProperty(
          'complete',
          true,
        );
        await expect(page.getByTestId('kn-doc-attachments-list')).toBeVisible();
        await settle(page);
        await shot(page, page, 'docs-attachments');

        await page.goto(app(`${base}/docs/${openDoc.id}/history?view=changes`));
        await expect(page.getByTestId('kn-doc-diff-line-added').first()).toBeVisible();
        await settle(page);
        await shot(page, page, 'docs-history');

        // A page of its own, deleted after the shot, so that the other docs shots keep their tree.
        const commented = await team.po.api.post<{ id: number }>(
          `/api/v1/projects/${project.id}/docs/pages`,
          { title: COMMENTED_PAGE[lang].title, body: COMMENTED_PAGE[lang].body },
        );
        for (const [author, body] of COMMENTED_PAGE[lang].comments) {
          await team[author].api.post(
            `/api/v1/projects/${project.id}/doc-pages/${commented.id}/comments`,
            { body },
          );
        }
        await page.goto(app(`${base}/docs/${commented.id}`));
        await expect(page.getByTestId('kn-comment-thread-list')).toBeVisible();
        await page.getByTestId('kn-comment-thread-input').scrollIntoViewIfNeeded();
        await settle(page);
        await shot(page, page, 'docs-comments');
        await team.po.api.delete(`/api/v1/projects/${project.id}/docs/pages/${commented.id}`);

        await page.goto(app('/spaces'));
        await expect(page.getByTestId(`kn-spaces-card-${spaceSample.key}`)).toBeVisible();
        await settle(page);
        await shot(page, page, 'spaces');

        await page.goto(app(`/spaces/${spaceSample.key}/${spacePage.id}`));
        await expect(page.getByTestId('kn-doc-page-body')).toBeVisible();
        await settle(page);
        await shot(page, page, 'space-docs');

        await page.getByTestId('kn-space-members-button').click();
        await expect(dialog(page).getByTestId('kn-space-members-table')).toBeVisible();
        await settle(page);
        await shot(dialog(page), page, 'space-members');
        await page.keyboard.press('Escape');

        await page.goto(app(`/projects/${kanban.id}/kanban`));
        await settle(page);
        await shot(page, page, 'kanban');

        const reportsPage = await po.newPage();
        await reportsPage.route('**/api/v1/projects/*/kanban/metrics*', (route) =>
          route.fulfill({ json: metrics }),
        );
        await reportsPage.goto(app(`/projects/${kanban.id}/reports`));
        await expect(reportsPage.getByTestId('kn-kanban-metrics-throughput-bars')).toBeVisible();
        await settle(reportsPage);
        await shot(reportsPage, reportsPage, 'kanban-throughput');
        await reportsPage.getByTestId('kn-kanban-metrics-tab-cycleTime').click();
        await expect(reportsPage.getByTestId('kn-kanban-metrics-cycleTime-chart')).toBeVisible();
        await reportsPage.waitForTimeout(600);
        await shot(reportsPage, reportsPage, 'kanban-cycle-time');
        await reportsPage.close();

        await page.goto(app(`${base}/board`));
        await settle(page);
        await page.getByTestId('kn-report-board-button').click();
        await expect(page.getByTestId('kn-report-sprint-remaining-chart')).toBeVisible();
        await page.waitForTimeout(600);
        await shot(dialogBox(page), page, 'sprint-burndown');
        await page.keyboard.press('Escape');

        await page.goto(app(`${base}/members`));
        await settle(page);
        await shot(page, page, 'members');

        await page.goto(app(`${base}/settings/general`));
        await expect(page.getByTestId('kn-project-settings-export-button')).toBeVisible();
        await settle(page);
        await shot(page.getByTestId('kn-project-settings-export'), page, 'project-export');

        await page.goto(app('/settings/notifications'));
        await expect(page.getByTestId('kn-notification-settings-email-switch')).toBeVisible();
        await settle(page);
        await shot(page, page, 'notifications', 360);
        await po.close();

        const system = await open(team.po.api, { systemPreferences: true });
        const preferencesPage = await system.newPage();
        await preferencesPage.goto(app('/settings/display'));
        await expect(preferencesPage.getByTestId('kn-profile-preferences-page')).toBeVisible();
        await settle(preferencesPage);
        await shot(preferencesPage, preferencesPage, 'preferences', 440);
        await system.close();

        // The consent page as an MCP client opens it; the details do not need a pending authorization.
        const consenting = await open(team.po.api);
        const consentPage = await consenting.newPage();
        const consentQuery = new URLSearchParams({
          client_id: 'kanop-mcp',
          scope: 'openid profile kanop.mcp',
          state: 'documentation',
        });
        await consentPage.goto(app(`/consent?${consentQuery}`));
        await expect(consentPage.getByTestId('kn-consent-allow-button')).toBeVisible();
        await settle(consentPage);
        await shot(consentPage.getByTestId('kn-consent-card'), consentPage, 'consent');
        await consenting.close();

        const developer = await open(team.dev1.api);
        const boardPage = await developer.newPage();
        await boardPage.goto(app(`${base}/board`));
        await settle(boardPage);
        await shot(boardPage, boardPage, 'board');
        // The SEPA lane: the pink tasks filled with their colour, the green feature as their chip.
        await shot(
          boardPage.getByTestId(`kn-board-row-story-${storyWithComments}`),
          boardPage,
          'board-task-colour',
        );
        // The story picker of "Move to a story of the project", its list open.
        await boardPage
          .locator('[data-testid^="kn-task-card-"][data-testid$="-menu"]')
          .first()
          .click();
        await boardPage
          .locator('[data-testid^="kn-task-card-"][data-testid$="-moveToStory"]')
          .click();
        await boardPage.getByTestId('kn-story-pick-input').click();
        await expect(boardPage.getByRole('option').first()).toBeVisible();
        await settle(boardPage);
        await shot(boardPage, boardPage, 'board-move-to-story');
        await boardPage.keyboard.press('Escape');
        await boardPage.getByTestId('kn-story-pick-cancel-button').click();
        await expect(boardPage.getByTestId('kn-story-pick-form')).toHaveCount(0);

        await boardPage.goto(app('/settings/forges'));
        await expect(boardPage.getByTestId('kn-forge-accounts-list')).toBeVisible();
        await settle(boardPage);
        await shot(boardPage, boardPage, 'forge-accounts', 580);
        await developer.close();

        for (const [path, name] of [[`${base}/board`, 'board-768']]) {
          const tablet = await open(team.dev1.api, { width: 768 });
          const tabletPage = await tablet.newPage();
          await tabletPage.goto(app(path));
          await settle(tabletPage);
          await shot(tabletPage, tabletPage, name);
          await tablet.close();
        }

        // The other language's run shares the database: the search keeps the accounts of this language.
        const administrator = await open(adminApi);
        const usersPage = await administrator.newPage();
        await usersPage.goto(app('/settings/admin/users'));
        const search = usersPage.getByTestId('kn-admin-users-search-input');
        await search.fill(`.${lang}`);
        await search.blur();
        await expect(usersPage.locator('[data-testid^="kn-admin-users-row-"]')).toHaveCount(
          PEOPLE.length,
        );
        await settle(usersPage);
        await shot(usersPage, usersPage, 'admin-users');
        await administrator.close();

        // The audit log is shown with a sample answer, the same in every run.
        const audited = await open(adminApi);
        const auditPage = await audited.newPage();
        await auditPage.route('**/api/v1/admin/audit-events?**', (route) =>
          route.fulfill({ json: { items: sampleAuditEvents(lang), total: 7 } }),
        );
        await auditPage.route('**/api/v1/admin/audit-settings', (route) =>
          route.fulfill({ json: { retentionDays: 365 } }),
        );
        await auditPage.goto(app('/settings/admin/audit'));
        await expect(auditPage.getByTestId('kn-admin-audit-table')).toBeVisible();
        await settle(auditPage);
        await shot(auditPage, auditPage, 'audit-log');
        await audited.close();

        const provisioned = await open(adminApi);
        const provisioningPage = await provisioned.newPage();
        await provisioningPage.goto(app('/settings/admin/provisioning'));
        await expect(
          provisioningPage.getByTestId('kn-admin-provisioning-connection'),
        ).toBeVisible();
        await settle(provisioningPage);
        await shot(provisioningPage, provisioningPage, 'admin-provisioning');
        await provisioned.close();

        // The Apps card of the settings is shown with a sample answer, one app on.
        const appsContext = await open(team.po.api);
        const appsPage = await appsContext.newPage();
        await appsPage.route(`**/api/v1/projects/${project.id}/apps`, (route) =>
          route.fulfill({
            json: [
              {
                id: 'forge-automation',
                name: 'Forge automation',
                description: 'Moves stories and tasks from forge events.',
                docsPath: 'user-guide/apps/',
                enabled: true,
                active: true,
                updatedAt: null,
                updatedBy: null,
              },
              {
                id: 'doc-diagrams',
                name: 'draw.io diagrams',
                description: 'Creates and edits draw.io diagrams in the documentation pages.',
                docsPath: 'user-guide/apps/',
                enabled: false,
                active: false,
                updatedAt: null,
                updatedBy: null,
              },
            ],
          }),
        );
        await appsPage.goto(app(`${base}/settings/apps`));
        const appsCard = appsPage.getByTestId('kn-project-apps');
        await expect(appsPage.getByTestId('kn-project-app-forge-automation-disable')).toBeVisible();
        await appsCard.scrollIntoViewIfNeeded();
        await settle(appsPage);
        await shot(appsCard, appsPage, 'apps');
        await appsContext.close();

        // The retrospective board is an app: shown with a sample board and the project's app on.
        const retroContext = await open(team.po.api);
        const retroPage = await retroContext.newPage();
        await answerRetrospective(retroPage, project.id, currentSprint, lang);
        await retroPage.goto(app(`${base}/retrospective/${currentSprint}`));
        await expect(retroPage.getByTestId('kn-retrospective-column-keep')).toBeVisible();
        await settle(retroPage);
        await shot(retroPage, retroPage, 'retrospective');
        await retroContext.close();

        // Planning poker is an app too: the project is answered with the app on and the votes with a sample.
        for (const [who, name] of [
          ['dev1', 'poker-vote'],
          ['po', 'poker-reveal'],
        ] as const) {
          const pokerContext = await open(team[who].api);
          const pokerPage = await pokerContext.newPage();
          await answerPoker(pokerPage, project.id, storyWithComments, team, who === 'dev1');
          await pokerPage.goto(app(`${base}/backlog?story=${storyWithComments}&tab=poker`));
          await expect(pokerPage.getByTestId('kn-poker-panel')).toBeVisible();
          await expect(pokerPage.getByTestId('kn-poker-round')).toBeVisible();
          await settle(pokerPage);
          await shot(pokerPage, pokerPage, name);
          await pokerContext.close();
        }

        // Branding: the page of a folder is shown with a sample answer, the app itself branded the same way.
        const branded = await open(adminApi);
        const brandingPage = await branded.newPage();
        await answerBranding(brandingPage, data.branding);
        await brandingPage.goto(app('/settings/admin/branding'));
        await expect(brandingPage.getByTestId('kn-admin-branding-items')).toBeVisible();
        await settle(brandingPage);
        await shot(brandingPage, brandingPage, 'branding');
        await branded.close();
      }
    });
  }

  // The assistant page alone, so it can be captured again without the rest (-g "assistant").
  for (const lang of ['en', 'fr'] as const) {
    test(`capture assistant ${lang}`, async ({ browser, adminApi }) => {
      const sample = ASSISTANT_SAMPLE[lang];
      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        await page.route('**/api/v1/admin/assistant-settings', (route) =>
          route.fulfill({ json: sample.settings }),
        );
        await page.route('**/api/v1/projects?scope=*', (route) =>
          route.fulfill({
            json:
              new URL(route.request().url()).searchParams.get('scope') === 'mine'
                ? sample.projects
                : [],
          }),
        );
        await page.goto(app('/settings/admin/assistant'));
        await expect(page.getByTestId('kn-admin-assistant-key-saved')).toBeVisible();
        await settle(page);
        const body = expect(page.locator('body'));
        await (dark
          ? body.toHaveAttribute('tuitheme', 'dark')
          : body.not.toHaveAttribute('tuitheme'));
        await page.screenshot({
          path: join(outputDir(lang, dark ? 'dark' : 'light'), 'assistant.png'),
          animations: 'disabled',
          fullPage: true,
        });
        await context.close();
      }
    });
  }

  // Files attached to a story and to a sprint (-g "capture attachments").
  for (const lang of ['en', 'fr'] as const) {
    test(`capture attachments ${lang}`, async ({ browser, adminApi }) => {
      const sample = ATTACHMENT_SAMPLE[lang];
      const project = await adminApi.createProject({ name: sample.project });
      const story = await adminApi.createStory(project.id, { name: sample.story });
      const release = await adminApi.createRelease(project.id);
      const [sprint] = await adminApi.generateSprints(project.id, release.id);
      const attach = (path: string, name: string, mimeType: string) =>
        adminApi.upload(`/api/v1/projects/${project.id}/${path}/attachments`, {
          file: {
            name,
            mimeType,
            // The server reads the type from the bytes: an image needs a real PNG header for its icon.
            buffer: mimeType.startsWith('image/')
              ? Buffer.concat([PNG, Buffer.alloc(9000)])
              : Buffer.from(`${name}\n`.repeat(400)),
          },
        });
      for (const [name, type] of sample.files) {
        await attach(`stories/${story.id}`, name, type);
      }
      await attach(`sprints/${sprint.id}`, sample.sprintFile, 'application/pdf');
      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        const dir = outputDir(lang, dark ? 'dark' : 'light');
        await page.goto(app(`/projects/${project.id}/backlog?story=${story.id}`));
        await expect(page.getByTestId('kn-story-detail')).toBeVisible();
        await page.getByTestId('kn-story-detail-tab-attachments').click();
        await expect(page.getByTestId('kn-attachments-list')).toBeVisible();
        await settle(page);
        await shoot(page, page, join(dir, 'story-attachments.png'));

        await page.goto(app(`/projects/${project.id}/planning`));
        await settle(page);
        await page.getByTestId(`kn-sprint-${sprint.id}-title`).click();
        await page.getByTestId('kn-sprint-detail-tab-attachments').click();
        await expect(page.getByTestId('kn-attachments-list')).toBeVisible();
        await settle(page);
        await shoot(
          page.getByTestId('kn-sprint-detail'),
          page,
          join(dir, 'sprint-attachments.png'),
        );
        await context.close();
      }
    });
  }

  // The access tokens page and its creation dialog (-g "capture tokens"); the tokens and the projects are
  // answered in the browser, so the list shows each kind of limit without filling the shared server.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture tokens ${lang}`, async ({ browser, adminApi }) => {
      const sample = TOKEN_SAMPLE[lang];
      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        await page.route('**/api/v1/me/tokens', (route) =>
          route.request().method() === 'GET'
            ? route.fulfill({ json: tokenSample(lang) })
            : route.abort(),
        );
        await page.route('**/api/v1/projects?scope=*', (route) =>
          route.fulfill({
            json:
              new URL(route.request().url()).searchParams.get('scope') === 'mine'
                ? ASSISTANT_SAMPLE[lang].projects
                : [],
          }),
        );
        await page.goto(app('/settings/tokens'));
        await expect(page.getByTestId('kn-access-tokens-limits').first()).toBeVisible();
        await settle(page);
        const body = expect(page.locator('body'));
        await (dark
          ? body.toHaveAttribute('tuitheme', 'dark')
          : body.not.toHaveAttribute('tuitheme'));
        const folder = outputDir(lang, dark ? 'dark' : 'light');
        await shoot(page, page, join(folder, 'access-tokens.png'), 560);

        await page.getByTestId('kn-access-tokens-create-button').click();
        await page.getByTestId('kn-token-create-name-input').fill(sample.newToken);
        await page.getByTestId('kn-token-create-level-READ').check();
        await page.getByTestId('kn-token-create-projects-input').click();
        await page.getByTestId('kn-token-create-projects-option-11').click();
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('kn-token-create-projects-hint')).toBeVisible();
        await page.waitForTimeout(400);
        await shoot(dialogBox(page), page, join(folder, 'token-create.png'));
        await context.close();
      }
    });
  }

  // The assistant panel beside the backlog (-g "capture assistant panel"): the conversation and the
  // change waiting for its confirmation are answered in the browser, the model is not called.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture assistant panel ${lang}`, async ({ browser, adminApi }) => {
      const sample = ASSISTANT_PANEL_SAMPLE[lang];
      const project = await adminApi.createProject({ name: sample.project });
      const story = await adminApi.createStory(project.id, { name: sample.story });
      const conversation = {
        id: 7,
        title: sample.question,
        projectId: project.id,
        sprintId: null,
        createdAt: '2026-12-02T09:00:00Z',
        updatedAt: '2026-12-02T09:01:00Z',
        messages: [
          message(1, 'USER', { content: sample.question }),
          message(2, 'TOOL', {
            toolName: 'list_stories',
            arguments: { projectId: project.id },
            content: '[]',
          }),
          message(3, 'ASSISTANT', { content: sample.answer }),
          message(4, 'USER', { content: sample.request }),
          message(5, 'TOOL', {
            toolName: 'update_story',
            arguments: { projectId: project.id, storyId: story.id, name: sample.renamed },
            before: JSON.stringify({ id: story.id, name: sample.story }),
            confirmation: 'PENDING',
          }),
        ],
      };
      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        await page.route('**/api/v1/assistant/status*', (route) =>
          route.fulfill({
            json: { enabled: true, projectAllowed: true, capReached: false, resetsAt: null },
          }),
        );
        await page.route('**/api/v1/assistant/conversations', (route) =>
          route.fulfill({ json: [{ ...conversation, messages: undefined }] }),
        );
        await page.route('**/api/v1/assistant/conversations/7', (route) =>
          route.fulfill({ json: conversation }),
        );
        await page.goto(app(`/projects/${project.id}/backlog`));
        await page.getByTestId('kn-shell-assistant-button').click();
        await expect(page.getByTestId('kn-assistant-confirmation')).toBeVisible();
        // The button's hint would cover the panel header.
        await page.mouse.move(600, 600);
        await expect(page.locator('tui-hint')).toHaveCount(0);
        await settle(page);
        const body = expect(page.locator('body'));
        await (dark
          ? body.toHaveAttribute('tuitheme', 'dark')
          : body.not.toHaveAttribute('tuitheme'));
        await page.screenshot({
          path: join(outputDir(lang, dark ? 'dark' : 'light'), 'assistant-panel.png'),
          animations: 'disabled',
        });
        await context.close();
      }
    });
  }

  // The Access page alone (-g "capture access"); the switches are answered in the browser so the
  // shared server keeps its tokens working.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture access ${lang}`, async ({ browser, adminApi }) => {
      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        await page.route('**/api/v1/admin/programmatic-access', (route) =>
          route.fulfill({
            json: {
              personalTokensEnabled: true,
              personalTokensLockedBy: null,
              mcpEnabled: true,
              mcpLockedBy: null,
              activePersonalTokens: 12,
              activeMcpTokens: 5,
            },
          }),
        );
        await page.goto(app('/settings/admin/access'));
        await expect(page.getByTestId('kn-admin-access-personalTokens-switch')).toBeChecked();
        const notice = page.getByTestId('kn-admin-access-upgrade-close');
        if (await notice.isVisible()) {
          await notice.click();
        }
        await settle(page);
        const body = expect(page.locator('body'));
        await (dark
          ? body.toHaveAttribute('tuitheme', 'dark')
          : body.not.toHaveAttribute('tuitheme'));
        await page.screenshot({
          path: join(outputDir(lang, dark ? 'dark' : 'light'), 'access.png'),
          animations: 'disabled',
          fullPage: true,
        });
        await context.close();
      }
    });
  }
  // The tags pages alone (-g "capture tags"); the catalogue is answered in the browser so the shots
  // show a realistic list without filling the shared server with tags.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture tags ${lang}`, async ({ browser, adminApi }) => {
      const sample = TAG_SAMPLE[lang];
      const project = await adminApi.createProject({ name: sample.project });
      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        await page.route(`**/api/v1/projects/${project.id}/tags?*`, (route) =>
          route.fulfill({ json: sample.tags(project.id) }),
        );
        await page.route(`**/api/v1/projects/${project.id}/tags/*/usage`, (route) =>
          route.fulfill({ json: { stories: 7, tasks: 3, features: 1 } }),
        );
        await page.goto(app(`/projects/${project.id}/settings/tags`));
        await expect(page.getByTestId('kn-tag-catalog-global')).toBeVisible();
        await settle(page);
        const body = expect(page.locator('body'));
        await (dark
          ? body.toHaveAttribute('tuitheme', 'dark')
          : body.not.toHaveAttribute('tuitheme'));
        const folder = outputDir(lang, dark ? 'dark' : 'light');
        await page.screenshot({
          path: join(folder, 'tags.png'),
          animations: 'disabled',
          fullPage: true,
        });
        await page.getByTestId('kn-tag-1-delete').click();
        await expect(dialogBox(page)).toBeVisible();
        await page.waitForTimeout(400);
        await dialogBox(page).screenshot({
          path: join(folder, 'tags-delete.png'),
          animations: 'disabled',
        });
        await context.close();
      }
    });
  }
  // My tasks (-g "capture my tasks"): a developer holding tasks in two projects, open tasks and daily view.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture my tasks ${lang}`, async ({ browser, newApi, adminApi }) => {
      const sample = MY_TASKS_SAMPLE[lang];
      const dev = await createUser(newApi, adminApi, {
        username: `sofia.almeida.tasks.${lang}`,
        email: `sofia.almeida.tasks.${lang}@example.org`,
        password: randomPassword(),
        firstName: 'Sofia',
        lastName: 'Almeida',
      });
      await dev.api.put('/api/v1/me/preferences', { emailNotifications: true, language: lang });
      for (const seed of sample.projects) {
        const project = await dev.api.createProject({ name: seed.name, pkey: seed.pkey });
        const release = await dev.api.createRelease(project.id);
        const sprint = await dev.api.createSprint(project.id, release.id, {
          startDate: addDays(0),
          endDate: addDays(13),
        });
        const story = await dev.api.readyStory(project.id, { effort: 5, name: seed.story });
        await dev.api.planStory(project.id, story.id, sprint.id);
        await dev.api.activateSprint(project.id, sprint.id);
        for (const [name, state, blocked] of seed.tasks) {
          const task = await dev.api.createStoryTask(project.id, story.id, { name });
          await dev.api.takeTask(project.id, task.id);
          if (state !== 'TODO') {
            await dev.api.setTaskState(project.id, task.id, state);
          }
          if (blocked) {
            await dev.api.put(`/api/v1/projects/${project.id}/tasks/${task.id}/blocked`, {
              blocked: true,
            });
          }
        }
      }
      for (const dark of [false, true]) {
        const context = await openContext(browser, dev.api, lang, { dark });
        const page = await context.newPage();
        const folder = outputDir(lang, dark ? 'dark' : 'light');
        await page.goto(app('/my-tasks'));
        await expect(page.getByTestId('kn-my-tasks-page').locator('li').first()).toBeVisible();
        await settle(page);
        await shoot(page, page, join(folder, 'my-tasks.png'), 620);
        await page.getByTestId('kn-my-tasks-daily-tab').click();
        await pickOption(page, 'kn-my-tasks-daily-project', sample.projects[0].name);
        await expect(page.getByTestId('kn-my-tasks-daily-inProgress')).toContainText(
          sample.projects[0].tasks[0][0],
        );
        // A click on the empty page closes the hint the pointer opened and moves the focus off the select.
        await page.mouse.click(1000, 560);
        await settle(page);
        await shoot(page, page, join(folder, 'my-tasks-daily.png'), 620);
        await context.close();
      }
    });
  }
  // The tag picker alone (-g "capture tag picker"): a story's Tags field open on a coloured catalogue.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture tag picker ${lang}`, async ({ browser, adminApi }) => {
      const sample = TAG_SAMPLE[lang];
      const project = await adminApi.createProject({ name: sample.pickerProject });
      const tags = sample.tags(project.id) as {
        name: string;
        color: string;
        scope: string;
        archived: boolean;
      }[];
      for (const tag of tags.filter((tag) => tag.scope === 'PROJECT' && !tag.archived)) {
        await adminApi.post(`/api/v1/projects/${project.id}/tags`, {
          name: tag.name,
          color: tag.color,
        });
      }
      const story = await adminApi.createStory(project.id, { name: sample.story });
      const [first, second] = tags;
      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        await page.goto(app(`/projects/${project.id}/backlog?story=${story.id}`));
        const field = page.getByTestId('kn-story-detail-tags-input');
        await expect(field).toBeVisible();
        if (!dark) {
          await field.click();
          for (const name of [first.name, second.name]) {
            const option = page.getByRole('option', { name });
            await expect(option).toBeVisible();
            await option.click();
          }
          await page.keyboard.press('Escape');
          const saved = page.waitForResponse(
            (response) =>
              response.request().method() === 'PUT' &&
              response.url().endsWith(`/stories/${story.id}`),
          );
          await page.getByTestId('kn-story-detail-save-button').click();
          expect((await saved).ok()).toBe(true);
        }
        await settle(page);
        await field.click();
        await expect(page.getByTestId('kn-story-detail-tags-input-options')).toBeVisible();
        await page.waitForTimeout(400);
        const body = expect(page.locator('body'));
        await (dark
          ? body.toHaveAttribute('tuitheme', 'dark')
          : body.not.toHaveAttribute('tuitheme'));
        await page.screenshot({
          path: join(outputDir(lang, dark ? 'dark' : 'light'), 'tag-picker.png'),
          animations: 'disabled',
        });
        await context.close();
      }
    });
  }
  // Tags on a story note (-g "capture note tags"): their own row under a long feature, "+n" for the rest.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture note tags ${lang}`, async ({ browser, adminApi }) => {
      const sample = TAG_SAMPLE[lang];
      const project = await adminApi.createProject({ name: sample.notesProject });
      const tags = (
        sample.tags(project.id) as {
          name: string;
          color: string;
          scope: string;
          archived: boolean;
        }[]
      ).filter((tag) => tag.scope === 'PROJECT' && !tag.archived);
      for (const tag of tags) {
        await adminApi.post(`/api/v1/projects/${project.id}/tags`, {
          name: tag.name,
          color: tag.color,
        });
      }
      const feature = await adminApi.createFeature(project.id, sample.feature);
      const story = await adminApi.createStory(project.id, {
        name: sample.story,
        featureId: feature.id,
        tags: tags.map((tag) => tag.name),
      });
      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        await page.goto(app(`/projects/${project.id}/backlog`));
        const note = page.getByTestId(`kn-story-row-${story.uid}`).locator('kn-story-note');
        await expect(note.getByTestId('kn-note-tags-more')).toBeVisible();
        await settle(page);
        await shoot(note, page, join(outputDir(lang, dark ? 'dark' : 'light'), 'note-tags.png'));
        await context.close();
      }
    });
  }
  // Pages linked to code (-g "capture code links"): the link, the merged requests and the app state are
  // answered in the browser, as they need a forge that sends merges.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture code links ${lang}`, async ({ browser, adminApi }) => {
      const sample = CODE_LINK_SAMPLE[lang];
      const project = await adminApi.createProject({ name: sample.project });
      const doc = await adminApi.post<{
        id: number;
        uid: number;
        reference: string;
        title: string;
      }>(`/api/v1/projects/${project.id}/docs/pages`, { title: sample.title, body: sample.body });
      const webUrl = `https://github.com/${sample.repository}`;
      const reviews = sample.reviews.map(([number, title], i) => ({
        id: number,
        number,
        title,
        url: `${webUrl}/pull/${number}`,
        mergedAt: new Date(Date.now() - (2 - i) * 86_400_000).toISOString(),
        flaggedAt: new Date(Date.now() - (2 - i) * 86_400_000).toISOString(),
      }));
      const link = {
        pageId: doc.id,
        repositoryId: 41,
        repositoryPath: sample.repository,
        repositoryWebUrl: webUrl,
        paths: ['src/auth/signing/**', 'src/auth/TokenService.java'],
        toReview: true,
        reviews,
        updatedAt: '2026-11-20T09:00:00Z',
        updatedBy: null,
      };
      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        await page.route(
          (url) => url.pathname === `/api/v1/projects/${project.id}`,
          async (route) => {
            const response = await route.fetch();
            const json = await response.json();
            const apps = (json.apps ?? []).filter(
              (app: { id: string }) => app.id !== 'doc-code-links',
            );
            await route.fulfill({
              response,
              json: { ...json, apps: [...apps, { id: 'doc-code-links', active: true }] },
            });
          },
        );
        await page.route(
          `**/api/v1/projects/${project.id}/docs/pages/${doc.id}/code-link`,
          (route) => route.fulfill({ json: link }),
        );
        await page.route(`**/api/v1/projects/${project.id}/docs/reviews`, (route) =>
          route.fulfill({
            json: [
              {
                pageId: doc.id,
                uid: doc.uid,
                reference: doc.reference,
                title: doc.title,
                repositoryId: link.repositoryId,
                repositoryPath: link.repositoryPath,
                repositoryWebUrl: link.repositoryWebUrl,
                reviews,
              },
            ],
          }),
        );
        const folder = outputDir(lang, dark ? 'dark' : 'light');
        await page.goto(app(`/projects/${project.id}/docs/${doc.id}`));
        await expect(page.getByTestId('kn-doc-code-review')).toBeVisible();
        await settle(page);
        const body = expect(page.locator('body'));
        await (dark
          ? body.toHaveAttribute('tuitheme', 'dark')
          : body.not.toHaveAttribute('tuitheme'));
        await shoot(page, page, join(folder, 'docs-code-review.png'), 640);

        await page.getByTestId('kn-project-docs-reviews-link').click();
        await expect(page.getByTestId(`kn-docs-reviews-row-${doc.id}`)).toBeVisible();
        await settle(page);
        await shoot(page, page, join(folder, 'docs-reviews.png'), 520);
        await context.close();
      }
    });
  }
  // Project import (-g "capture import"): the preview of an export with a story map and two people.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture import ${lang}`, async ({ browser, newApi, adminApi }) => {
      const sample = IMPORT_SAMPLE[lang];
      const project = await adminApi.createProject({ name: sample.project, pkey: sample.pkey });
      const member = await createUser(newApi, adminApi, {
        username: `lucas.martin.import.${lang}`,
        email: `lucas.martin.import.${lang}@example.org`,
        password: randomPassword(),
        firstName: 'Lucas',
        lastName: 'Martin',
      });
      await adminApi.setRoles(project.id, member.user.id, ['TEAM_MEMBER']);
      const feature = await adminApi.createFeature(project.id, sample.feature);
      for (const name of sample.stories) {
        await adminApi.createStory(project.id, { name, featureId: feature.id });
      }
      const zip = await adminApi.exportProject(project.id);

      for (const dark of [false, true]) {
        const context = await openContext(browser, adminApi, lang, { dark });
        const page = await context.newPage();
        await page.goto(app('/projects/import'));
        await page.getByTestId('kn-project-import-file-input').setInputFiles({
          name: `${sample.pkey}-2026-12-07.zip`,
          mimeType: 'application/zip',
          buffer: zip,
        });
        await expect(page.getByTestId('kn-project-import-form')).toBeVisible();
        await page.getByTestId('kn-project-import-pkey-input').fill(`${sample.pkey}2`);
        await page.getByTestId('kn-project-import-name-input').fill(sample.copy);
        await settle(page);
        await page.screenshot({
          path: join(outputDir(lang, dark ? 'dark' : 'light'), 'project-import.png'),
          animations: 'disabled',
          fullPage: true,
        });
        await page.getByTestId('kn-project-import-cancel-button').click();
        await expect(page).toHaveURL(/\/projects$/);
        await context.close();
      }
    });
  }
  // Portfolios (-g "capture portfolios"): two projects followed together, the page and its dialog.
  for (const lang of ['en', 'fr'] as const) {
    test(`capture portfolios ${lang}`, async ({ browser, newApi, adminApi }) => {
      const sample = {
        en: {
          portfolio: 'Online shop',
          description: 'The shop and its mobile app, released together.',
          projects: ['Webshop', 'Mobile app'],
          stories: ['Pay by card', 'Track my order', 'Save my cart'],
        },
        fr: {
          portfolio: 'Boutique en ligne',
          description: 'La boutique et son application mobile, livrées ensemble.',
          projects: ['Boutique web', 'Application mobile'],
          stories: ['Payer par carte', 'Suivre ma commande', 'Garder mon panier'],
        },
      }[lang];
      const owner = await createUser(newApi, adminApi, {
        username: `ines.moreau.portfolio.${lang}`,
        email: `ines.moreau.portfolio.${lang}@example.org`,
        password: randomPassword(),
        firstName: 'Ines',
        lastName: 'Moreau',
      });
      await owner.api.put('/api/v1/me/preferences', { emailNotifications: true, language: lang });
      const ids: number[] = [];
      for (const [index, name] of sample.projects.entries()) {
        const project = await owner.api.createProject({
          name,
          pkey: `PF${lang.toUpperCase()}${index}`,
        });
        ids.push(project.id);
        const release = await owner.api.createRelease(project.id, { name: 'R1' });
        const first = await owner.api.createSprint(project.id, release.id, {
          startDate: addDays(0),
          endDate: addDays(13),
        });
        const second = await owner.api.createSprint(project.id, release.id, {
          startDate: addDays(14),
          endDate: addDays(27),
        });
        // A closed first sprint and a second one under way, so the progress chart has a line.
        const stories = [];
        const efforts = index === 0 ? [5, 8, 3] : [3, 5];
        for (const [position, name] of sample.stories.slice(index).entries()) {
          const story = await owner.api.readyStory(project.id, {
            effort: efforts[position],
            name,
          });
          await owner.api.planStory(project.id, story.id, first.id);
          stories.push(story);
        }
        await owner.api.activateSprint(project.id, first.id);
        await owner.api.doneStory(project.id, stories[0]!.id);
        await owner.api.closeSprint(project.id, first.id);
        for (const story of stories.slice(1)) {
          await owner.api.planStory(project.id, story.id, second.id);
        }
        await owner.api.activateSprint(project.id, second.id);
        if (stories[1]) {
          await owner.api.doneStory(project.id, stories[1].id);
        }
      }
      const portfolio = await owner.api.post<{ id: number }>('/api/v1/portfolios', {
        fkey: `SHOP${lang.toUpperCase()}`,
        name: sample.portfolio,
        description: sample.description,
        projectIds: ids,
      });
      const stakeholder = await createUser(newApi, adminApi, {
        username: `paul.girard.portfolio.${lang}`,
        email: `paul.girard.portfolio.${lang}@example.org`,
        password: randomPassword(),
        firstName: 'Paul',
        lastName: 'Girard',
      });
      await owner.api.put(`/api/v1/portfolios/${portfolio.id}/members/${stakeholder.user.id}`, {
        role: 'STAKEHOLDER',
      });

      for (const dark of [false, true]) {
        const context = await openContext(browser, owner.api, lang, { dark });
        const page = await context.newPage();
        const folder = outputDir(lang, dark ? 'dark' : 'light');
        await page.goto(app(`/portfolios/${portfolio.id}`));
        await expect(page.getByTestId('kn-portfolio-project-sprint').first()).toContainText('S2');
        await expect(page.getByTestId('kn-portfolio-progress-chart')).toBeVisible();
        await settle(page);
        await shoot(page, page, join(folder, 'portfolio.png'), 520);
        await shoot(
          page.locator('kn-portfolio-progress'),
          page,
          join(folder, 'portfolio-progress.png'),
        );
        const members = page.getByTestId('kn-portfolio-members');
        await expect(members.getByTestId('kn-portfolio-members-table')).toBeVisible();
        await members.scrollIntoViewIfNeeded();
        await settle(page);
        await members.screenshot({
          path: join(folder, 'portfolio-members.png'),
          animations: 'disabled',
        });
        await page.getByTestId('kn-portfolio-edit-button').click();
        await expect(dialogBox(page)).toBeVisible();
        await page.waitForTimeout(400);
        await dialogBox(page).screenshot({
          path: join(folder, 'portfolio-edit.png'),
          animations: 'disabled',
        });
        await context.close();
      }
    });
  }
});
