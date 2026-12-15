// SPDX-License-Identifier: AGPL-3.0-only
import { transform } from "sucrase";

// Type stripping only: no type check, no module or syntax downlevelling, so line numbers stay close to the source.
export function strip(source, filePath) {
  return transform(source, {
    transforms: ["typescript"],
    filePath,
    disableESTransforms: true,
    keepUnusedImports: true,
  }).code;
}
