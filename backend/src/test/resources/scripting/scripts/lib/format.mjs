export function describe(input, story) {
  return `${story.name} moved from ${input.from} to ${input.to} by ${input.actor}`;
}
