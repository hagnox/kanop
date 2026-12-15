export default function (input, kanop) {
  const response = kanop.http.request({ method: "GET", url: "https://idm.example.test/memberships" });
  if (response.status !== 200) {
    throw new Error("IdM answered " + response.status);
  }
  return { memberships: response.body.memberships };
}
