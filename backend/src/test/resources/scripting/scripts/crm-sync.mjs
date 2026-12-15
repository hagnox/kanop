export default function (input, kanop) {
  const response = kanop.http.request({
    method: "POST",
    url: "https://crm.example.test/tickets",
    body: { story: input.story.name },
    auth: { secret: "CRM_TOKEN" },
  });
  const seen = [
    `status=${response.status}`,
    `echo=${JSON.stringify(response.body)}`,
    `process=${typeof process}`,
    `kanop=${Object.keys(kanop).join(",")}`,
  ].join(" ");
  kanop.comments.add(input.projectKey, "STORY", input.story.id, seen);
}
