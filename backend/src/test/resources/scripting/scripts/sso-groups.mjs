// Groups "kanop:<KEY>:<ROLE>[+<ROLE>]" give the logged-in user that membership. "steal:<user>:<KEY>"
// tries to give someone else a membership: Kanop must ignore it.
export default function (input, kanop) {
  const groups = (input.claims && input.claims.groups) || [];
  if (groups.includes("boom")) {
    throw new Error("mapping crashed");
  }
  const memberships = [];
  for (const group of groups) {
    const own = /^kanop:([A-Z0-9]+):([A-Z_+]+)$/.exec(group);
    if (own) {
      memberships.push({ user: { username: input.user.username }, projectKey: own[1], roles: own[2].split("+") });
    }
    const other = /^steal:([a-z0-9.]+):([A-Z0-9]+)$/.exec(group);
    if (other) {
      memberships.push({ user: { username: other[1] }, projectKey: other[2], roles: ["PRODUCT_OWNER"] });
    }
  }
  return { memberships };
}
