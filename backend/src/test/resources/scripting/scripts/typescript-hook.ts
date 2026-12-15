import { label, type Story } from "./lib/label.ts";

interface HookInput {
  projectKey: string;
  story: Story;
}

export default function (input: HookInput, kanop: any): void {
  const text: string = label(input.story);
  kanop.comments.add(input.projectKey, "STORY", input.story.id, text);
}
