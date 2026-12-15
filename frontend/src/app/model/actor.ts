// SPDX-License-Identifier: AGPL-3.0-only
/** A persona of a project, the "who" of "As a <actor>, I want ...". */
export interface Actor {
  id: number;
  uid: number;
  name: string;
  /** Stories written for this actor. */
  storyCount: number;
}

export interface ActorRequest {
  name: string;
}

export const MAX_ACTOR_NAME = 100;

/** How many actors one story may name (the server refuses more). */
export const MAX_ACTORS_PER_STORY = 20;
