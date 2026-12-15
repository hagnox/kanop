// SPDX-License-Identifier: AGPL-3.0-only
import { Service, inject } from '@angular/core';
import { DefaultTranspiler, TranspileParams } from '@jsverse/transloco';
import { Branding } from './branding';

/**
 * Transloco's transpiler with one more parameter for every text: `{{ product }}`, the product name of
 * the branding (Kanop when the instance is not branded). A parameter passed by the caller wins.
 */
@Service()
export class BrandedTranspiler extends DefaultTranspiler {
  private readonly branding = inject(Branding);

  override transpile({ params, ...rest }: TranspileParams): unknown {
    return super.transpile({
      ...rest,
      params: { product: this.branding.productName(), ...params },
    });
  }
}
