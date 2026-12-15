// SPDX-License-Identifier: AGPL-3.0-only
/** A tag of the catalogue (backend TagDto). */
export interface Tag {
  id: number;
  name: string;
  color: string;
  description: string | null;
  scope: 'GLOBAL' | 'PROJECT';
  projectId: number | null;
  archived: boolean;
}

/** How many items carry a tag (backend TagUsageDto). */
export interface TagUsage {
  stories: number;
  tasks: number;
  features: number;
}

export interface TagRequest {
  name: string;
  color: string;
  description: string | null;
  archived: boolean;
}

export const MAX_TAG_NAME_LENGTH = 50;
export const MAX_TAG_DESCRIPTION_LENGTH = 500;

/** How the server compares tag names (`Tag.key`): trimmed, lower case. */
export function tagKey(name: string): string {
  return name.trim().toLowerCase();
}
