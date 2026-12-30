const test = require("node:test");
const assert = require("node:assert/strict");
const { adminConfiguration, allowedEmails, verifiedAdmin, adminPath, adminLocale, isAuthorizedSession, SESSION_SECONDS } = require("../.next/admin-tests/access-policy.js");
const env = { FOURBRIDGES_ADMIN_ENABLED: "1", FOURBRIDGES_ADMIN_ORIGIN: "https://admin.example.test", FOURBRIDGES_ADMIN_SECRET: "a-fake-test-secret-only-not-for-use-1234", FOURBRIDGES_GOOGLE_CLIENT_ID: "test-google-id", FOURBRIDGES_GOOGLE_CLIENT_SECRET: "test-google-secret", FOURBRIDGES_ADMIN_EMAILS: "first@example.test, second@example.test" };
test("fails closed if disabled or any configuration missing", () => {
  assert.equal(adminConfiguration({}), null);
  for (const key of Object.keys(env)) { const copy = { ...env }; delete copy[key]; assert.equal(adminConfiguration(copy), null, key); }
  assert.equal(adminConfiguration({ ...env, FOURBRIDGES_ADMIN_SECRET: "short" }), null);
  assert.equal(adminConfiguration({ ...env, FOURBRIDGES_ADMIN_EMAILS: "*@example.test" }), null);
});
test("rejects unsafe canonical origins", () => {
  for (const origin of ["http://admin.example.test", "https://a:b@admin.example.test", "https://admin.example.test/path", "https://admin.example.test/?x=1", "https://admin.example.test/#x"]) assert.equal(adminConfiguration({ ...env, FOURBRIDGES_ADMIN_ORIGIN: origin }), null);
  assert.equal(adminConfiguration(env).origin, env.FOURBRIDGES_ADMIN_ORIGIN);
});
test("only exactly allowlisted, Google-verified accounts are authorized", () => {
  const list = allowedEmails(" FIRST@example.test, second@example.test, *@example.test");
  assert.equal(verifiedAdmin("FIRST@example.test", true, list), true);
  for (const email of ["first@example.test.evil.test","another@example.test","first+alias@example.test",null]) assert.equal(verifiedAdmin(email,true,list),false);
  for (const verified of [false,null,undefined,"true",1]) assert.equal(verifiedAdmin("first@example.test",verified,list),false);
});
test("server authorization rejects unverified, removed, expired, malformed and future sessions", () => {
  const now = 1800000000000, list = allowedEmails("first@example.test");
  const valid = { user: { email: "first@example.test", emailVerified: true }, session: { createdAt: new Date(now-1000), expiresAt: new Date(now+10000) } };
  assert.equal(isAuthorizedSession(valid,list,now),true);
  assert.equal(isAuthorizedSession(valid,new Set(),now),false);
  assert.equal(isAuthorizedSession(null,list,now),false);
  assert.equal(isAuthorizedSession({...valid,user:{...valid.user,emailVerified:false}},list,now),false);
  for (const patch of [{createdAt:new Date(now-SESSION_SECONDS*1000)}, {createdAt:new Date(now+1)}, {expiresAt:new Date(now)}, {createdAt:"invalid"}, {expiresAt:null}]) assert.equal(isAuthorizedSession({...valid,session:{...valid.session,...patch}},list,now),false);
});
test("callback path accepts only fixed language paths", () => {
  for (const v of ["https://evil.test","//evil.test","../","es/admin"]) assert.equal(adminPath(adminLocale(v)), "/admin");
  assert.equal(adminPath(adminLocale("es")), "/es/admin");
  assert.equal(adminPath(adminLocale("pt")), "/pt/admin");
});
