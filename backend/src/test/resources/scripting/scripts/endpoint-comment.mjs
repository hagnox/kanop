export default function (input, kanop) {
  const comment = kanop.comments.add(input.params.projectKey, "STORY", Number(input.params.storyId), input.body.text);
  return { status: 201, headers: { Location: `/comments/${comment.id}` }, body: { id: comment.id, author: comment.author.username } };
}
