// SPDX-License-Identifier: AGPL-3.0-only
import { Service, computed, inject } from '@angular/core';
import { Auth } from '../auth/auth';
import { drawioOrigin } from './drawio-protocol';

/** Whether draw.io is on (`kanop.docs.drawio.url`) and its origin, from the public configuration. */
@Service()
export class DrawioSettings {
  private readonly auth = inject(Auth);

  /** null while the configuration is unknown or draw.io is off. */
  readonly origin = computed(() => drawioOrigin(this.auth.config()?.drawioUrl));

  /** Reads the public configuration once if nothing has read it yet. */
  ensureLoaded(): void {
    this.auth.ensureConfig();
  }
}
