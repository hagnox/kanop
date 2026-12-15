// SPDX-License-Identifier: AGPL-3.0-only
/** A branding file read from the branding folder; `url` changes with its content. */
export interface BrandingAsset {
  url: string;
  version: string;
  mediaType: string;
}

/** `GET /api/v1/branding`: null means the Kanop default. */
export interface BrandingSettings {
  productName: string;
  brandColor: string | null;
  loginMessage: string | null;
  logoDark: BrandingAsset | null;
  logoLight: BrandingAsset | null;
  favicon: BrandingAsset | null;
}

/** The items of the branding folder, in display order. */
export const BRANDING_ITEMS = [
  'productName',
  'brandColor',
  'loginMessage',
  'logoDark',
  'logoLight',
  'favicon',
] as const;

export type BrandingItemName = (typeof BRANDING_ITEMS)[number];

/** Where an item comes from; `error` (written by the server, in English) when its file was refused. */
export interface BrandingItem {
  source: 'FILE' | 'DEFAULT';
  file: string | null;
  error: string | null;
}

/** `GET /api/v1/admin/branding`: the folder as read at startup. */
export interface BrandingSetup {
  /** Configured path, null when no folder is set. */
  folder: string | null;
  folderError: string | null;
  /** What the folder gives; its files are served by the administrator endpoint. */
  branding: BrandingSettings;
  items: Record<BrandingItemName, BrandingItem>;
  ignoredKeys: string[];
}

/** Name of the variable that points Kanop at the branding folder. */
export const BRANDING_DIR_VARIABLE = 'KANOP_BRANDING_DIR';

/** Settings file of the branding folder, and an example of it for the set-up card. */
export const BRANDING_SETTINGS_FILE = 'branding.json';
export const BRANDING_SETTINGS_EXAMPLE = `{
  "productName": "Acme Boards",
  "brandColor": "#0a7d4f",
  "loginMessage": "Sign in with your Acme account."
}`;

/** Files each item may come from, as the server looks them up. */
export const BRANDING_ITEM_FILES: Record<BrandingItemName, string> = {
  productName: BRANDING_SETTINGS_FILE,
  brandColor: BRANDING_SETTINGS_FILE,
  loginMessage: BRANDING_SETTINGS_FILE,
  logoDark: 'logo-dark.png | logo-dark.svg',
  logoLight: 'logo-light.png | logo-light.svg',
  favicon: 'favicon.png',
};
