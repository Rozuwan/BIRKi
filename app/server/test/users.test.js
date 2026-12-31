const test = require("node:test");
const assert = require("node:assert/strict");
require("dotenv").config();

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const app = require("../src/app");
const User = require("../src/models/user.model");

const TEST_DB = "birki_users_test";

function testUri(uri) {
  const match = uri.match(/^(mongodb(?:\+srv)?:\/\/[^/]+)\/[^?]*(\?.*)?$/);
  assert.ok(match, "MONGODB_URI must include a database path");
  return `${match[1]}/${TEST_DB}${match[2] || ""}`;
}

let server;
let baseUrl;
let admin;
let manager;
let cashier;

const tokenFor = (user) =>
  jwt.sign(
    { id: String(user._id), tokenVersion: user.tokenVersion },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "12h" }
  );

async function request(path, options = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: { "content-type": "application/json", ...(options.headers || {}) },
  });
  return { status: res.status, body: await res.json() };
}

test.before(async () => {
  await mongoose.connect(testUri(process.env.MONGODB_URI));
  await mongoose.connection.dropDatabase();
  await User.init();
  admin = await User.create({
    name: "Admin",
    email: "admin@example.com",
    passwordHash: "secret123",
    role: "admin",
  });
  manager = await User.create({
    name: "Manager",
    email: "manager@example.com",
    passwordHash: "secret123",
    role: "manager",
  });
  cashier = await User.create({
    name: "Cashier",
    email: "cashier@example.com",
    passwordHash: "secret123",
    role: "cashier",
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("users routes reject missing token and non-admin roles", async () => {
  assert.equal((await request("/api/users")).status, 401);
  for (const user of [manager, cashier]) {
    const res = await request("/api/users", {
      headers: { authorization: `Bearer ${tokenFor(user)}` },
    });
    assert.equal(res.status, 403);
  }
});

test("admin lists safe users without passwordHash", async () => {
  const res = await request("/api/users", {
    headers: { authorization: `Bearer ${tokenFor(admin)}` },
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 3);
  assert.deepEqual(res.body[0], {
    id: String(admin._id),
    name: "Admin",
    email: "admin@example.com",
    role: "admin",
    isActive: true,
  });
  for (const user of res.body) {
    assert.equal("passwordHash" in user, false);
  }
});

test("admin creates manager with normalized email and login works", async () => {
  const res = await request("/api/users", {
    method: "POST",
    headers: { authorization: `Bearer ${tokenFor(admin)}` },
    body: JSON.stringify({
      name: "  New Manager ",
      email: " New.Manager@Example.com ",
      password: "password123",
      role: "manager",
    }),
  });
  assert.equal(res.status, 201);
  assert.deepEqual(res.body, {
    id: res.body.id,
    name: "New Manager",
    email: "new.manager@example.com",
    role: "manager",
    isActive: true,
  });

  const login = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: "new.manager@example.com",
      password: "password123",
    }),
  });
  assert.equal(login.status, 200);
});

test("create rejects invalid role, bad fields and duplicate email", async () => {
  const headers = { authorization: `Bearer ${tokenFor(admin)}` };
  const post = (body) =>
    request("/api/users", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });

  const adminRole = await post({
    name: "Second Admin",
    email: "second@example.com",
    password: "password123",
    role: "admin",
  });
  assert.equal(adminRole.status, 400);

  const shortPassword = await post({
    name: "Short",
    email: "short@example.com",
    password: "short",
    role: "cashier",
  });
  assert.equal(shortPassword.status, 400);

  const missing = await post({ email: "missing@example.com" });
  assert.equal(missing.status, 400);

  const duplicate = await post({
    name: "Cashier Clone",
    email: " CASHIER@example.com ",
    password: "password123",
    role: "cashier",
  });
  assert.equal(duplicate.status, 409);

  const longPassword = await post({
    name: "Long Password",
    email: "long.password@example.com",
    password: "é".repeat(37),
    role: "cashier",
  });
  assert.equal(longPassword.status, 400);

  const count = await User.countDocuments();
  assert.equal(count, 4);
});

test("status route rejects non-admin, bad input, unknown id and admin target", async () => {
  const adminHeaders = { authorization: `Bearer ${tokenFor(admin)}` };
  const patch = (id, body, headers = adminHeaders) =>
    request(`/api/users/${id}/status`, {
      method: "PATCH",
      headers,
      body: JSON.stringify(body),
    });

  assert.equal(
    (
      await patch(
        manager._id,
        { isActive: false },
        { authorization: `Bearer ${tokenFor(manager)}` }
      )
    ).status,
    403
  );
  assert.equal((await patch(manager._id, {})).status, 400);
  assert.equal((await patch(manager._id, { isActive: "false" })).status, 400);
  assert.equal((await patch("not-an-id", { isActive: false })).status, 404);
  assert.equal(
    (await patch("507f1f77bcf86cd799439011", { isActive: false })).status,
    404
  );

  const adminTarget = await patch(admin._id, { isActive: false });
  assert.equal(adminTarget.status, 409);
  assert.equal((await User.findById(admin._id)).isActive, true);
});

test("deactivate blocks login and old token; reactivate restores login", async () => {
  const adminHeaders = { authorization: `Bearer ${tokenFor(admin)}` };
  const created = await request("/api/users", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      name: "Toggle Target",
      email: "toggle.target@example.com",
      password: "password123",
      role: "cashier",
    }),
  });
  assert.equal(created.status, 201);

  const login = async () =>
    request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "toggle.target@example.com",
        password: "password123",
      }),
    });
  const first = await login();
  assert.equal(first.status, 200);
  const oldToken = first.body.token;

  const patch = (isActive) =>
    request(`/api/users/${created.body.id}/status`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ isActive }),
    });

  const deactivated = await patch(false);
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.isActive, false);
  assert.equal("passwordHash" in deactivated.body, false);

  assert.equal((await login()).status, 401);
  assert.equal(
    (
      await request("/api/auth/me", {
        headers: { authorization: `Bearer ${oldToken}` },
      })
    ).status,
    401
  );

  const reactivated = await patch(true);
  assert.equal(reactivated.status, 200);
  assert.equal(reactivated.body.isActive, true);

  // deactivation bumped tokenVersion, so the old token stays dead
  assert.equal(
    (
      await request("/api/auth/me", {
        headers: { authorization: `Bearer ${oldToken}` },
      })
    ).status,
    401
  );

  const second = await login();
  assert.equal(second.status, 200);
  const me = await request("/api/auth/me", {
    headers: { authorization: `Bearer ${second.body.token}` },
  });
  assert.equal(me.status, 200);
});

test("password reset validates gating, input, id and admin target", async () => {
  const adminHeaders = { authorization: `Bearer ${tokenFor(admin)}` };
  const patch = (id, body, headers = adminHeaders) =>
    request(`/api/users/${id}/password`, {
      method: "PATCH",
      headers,
      body: JSON.stringify(body),
    });

  assert.equal((await request(`/api/users/${manager._id}/password`, {
    method: "PATCH",
    body: JSON.stringify({ password: "newpassword123" }),
  })).status, 401);
  assert.equal(
    (await patch(
      manager._id,
      { password: "newpassword123" },
      { authorization: `Bearer ${tokenFor(manager)}` }
    )).status,
    403
  );
  assert.equal((await patch(manager._id, { password: "short" })).status, 400);
  assert.equal(
    (await patch(manager._id, { password: "é".repeat(37) })).status,
    400
  );
  assert.equal((await patch("not-an-id", { password: "newpassword123" })).status, 404);
  assert.equal(
    (
      await patch("507f1f77bcf86cd799439011", { password: "newpassword123" })
    ).status,
    404
  );
  const adminTarget = await patch(admin._id, { password: "newpassword123" });
  assert.equal(adminTarget.status, 409);
});

test("password reset hashes new password, ends old sessions and old password fails", async () => {
  const adminHeaders = { authorization: `Bearer ${tokenFor(admin)}` };
  const created = await request("/api/users", {
    method: "POST",
    headers: adminHeaders,
    body: JSON.stringify({
      name: "Reset Target",
      email: "reset.target@example.com",
      password: "password123",
      role: "cashier",
    }),
  });
  assert.equal(created.status, 201);

  const login = (password) =>
    request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: "reset.target@example.com", password }),
    });
  const before = await login("password123");
  assert.equal(before.status, 200);
  const oldToken = before.body.token;

  const reset = await request(`/api/users/${created.body.id}/password`, {
    method: "PATCH",
    headers: adminHeaders,
    body: JSON.stringify({ password: "newpassword123" }),
  });
  assert.equal(reset.status, 200);
  assert.equal("passwordHash" in reset.body, false);

  assert.equal(
    (
      await request("/api/auth/me", {
        headers: { authorization: `Bearer ${oldToken}` },
      })
    ).status,
    401
  );
  assert.equal((await login("password123")).status, 401);

  const fresh = await login("newpassword123");
  assert.equal(fresh.status, 200);
  const freshMe = await request("/api/auth/me", {
    headers: { authorization: `Bearer ${fresh.body.token}` },
  });
  assert.equal(freshMe.status, 200);
});
