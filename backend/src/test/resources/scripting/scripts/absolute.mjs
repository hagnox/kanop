import secrets from "/etc/passwd" with { type: "json" };

export default function () {
  return secrets;
}
