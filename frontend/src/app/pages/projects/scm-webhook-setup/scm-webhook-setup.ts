// SPDX-License-Identifier: AGPL-3.0-only
import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { TuiButton, TuiNotification } from '@taiga-ui/core';
import { TuiButtonCopy } from '@taiga-ui/kit';
import { PUBLIC_FORGE_URL, ScmConnection, ScmType } from '../../../model/scm';

const STEPS: Record<ScmType, readonly string[]> = {
  GITHUB: ['open', 'url', 'type', 'secret', 'events'],
  GITLAB: ['open', 'url', 'secret', 'events'],
  GITEA: ['open', 'url', 'type', 'secret', 'events'],
  FORGEJO: ['open', 'url', 'type', 'secret', 'events'],
  BITBUCKET_CLOUD: ['open', 'url', 'secret', 'events'],
};

/** Where to paste the webhook URL in the forge, and what to enable there. */
@Component({
  imports: [TranslocoPipe, TuiButton, TuiButtonCopy, TuiNotification],
  selector: 'kn-scm-webhook-setup',
  styleUrl: './scm-webhook-setup.scss',
  templateUrl: './scm-webhook-setup.html',
})
export class ScmWebhookSetup {
  readonly connection = input.required<ScmConnection>();

  protected readonly steps = computed(() =>
    STEPS[this.connection().type].map((step) => `scm.webhook.${this.connection().type}.${step}`),
  );
  /** Self-managed forges often refuse webhooks to a local network by default. */
  protected readonly selfManaged = computed(() => {
    const { type, baseUrl } = this.connection();
    return baseUrl.replace(/\/+$/, '') !== PUBLIC_FORGE_URL[type];
  });
}
