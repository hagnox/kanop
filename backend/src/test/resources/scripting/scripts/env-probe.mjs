export default function (input, kanop) {
  let system = "allowed";
  try {
    Java.type("java.lang.System").getenv();
  } catch (error) {
    system = "denied";
  }
  const seen = [
    `process=${typeof process}`,
    `require=${typeof require}`,
    `polyglot=${typeof Polyglot}`,
    `system=${system}`,
    `secret=${typeof globalThis.KANOP_SCRIPT_SECRET_CRM_TOKEN}`,
  ].join(" ");
  kanop.comments.add(input.projectKey, "STORY", input.story.id, seen);
}
