import { describe } from "./lib/format.mjs";

export default function (input, kanop) {
  const story = kanop.stories.get(input.projectKey, input.story.id);
  kanop.log.info(`accepted ${story.name}`);
  kanop.comments.add(input.projectKey, "STORY", story.id, describe(input, story));
}
