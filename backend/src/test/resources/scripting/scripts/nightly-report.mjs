export default function (input, kanop) {
  const project = kanop.projects.get("SCH");
  kanop.http.request({
    method: "POST",
    url: "https://crm.example.test/reports",
    body: { project: project.pkey, trigger: input.trigger, schedule: input.schedule },
  });
  return { reported: project.pkey };
}
