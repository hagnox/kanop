export type Story = { id: number; name: string; uid: number };

enum Prefix {
  Typed = "typed",
}

export function label(story: Story): string {
  return `${Prefix.Typed}:${story.name as string}#${story.uid}`;
}
