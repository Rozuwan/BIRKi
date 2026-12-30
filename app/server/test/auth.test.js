const test = require("node:test");
const assert = require("node:assert/strict");
require("dotenv").config();

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const app = require("../src/app");
const User = require("../src/models/user.model");
const { requireRole } = require("../src/middleware/auth.middleware");

const TEST_DB = "birki_auth_test";

function testUri(uri) {
  const match = uri.match(/^(mongodb(?:\+srv)?:\/\/[^/]+)\/[^?]*(\?.*)?$/);
  assert.ok(match, "MONGODB_URI must include a database path");
  return `${match[1]}/${TEST_DB}${match[2] || ""}`;
}

let server;
let baseUrl;
let admin;
let password = "secret123";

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
    email: "  Admin@Example.com ",
    passwordHash: password,
    role: "admin",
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

test("user model normalizes email and hashes password with bcrypt cost 12", async () => {
  assert.equal(admin.email, "admin@example.com");
  assert.notEqual(admin.passwordHash, password);
  assert.equal(bcrypt.getRounds(admin.passwordHash), 12);
  assert.equal(await bcrypt.compare(password, admin.passwordHash), true);
});

test("login validates input and rejects wrong credentials", async () => {
  const missing = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: admin.email }),
  });
  assert.equal(missing.status, 400);

  const wrong = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: admin.email, password: "wrong-password" }),
  });
  assert.equal(wrong.status, 401);
});

test("login returns token and safe user without passwordHash", async () => {
  const res = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: " ADMIN@example.com ", password }),
  });
  assert.equal(res.status, 200);
  assert.equal(typeof res.body.token, "string");
  assert.deepEqual(res.body.user, {
    id: String(admin._id),
    name: "Admin",
    email: "admin@example.com",
    role: "admin",
  });
  assert.equal("passwordHash" in res.body.user, false);

  const me = await request("/api/auth/me", {
    headers: { authorization: `Bearer ${res.body.token}` },
  });
  assert.equal(me.status, 200);
  assert.deepEqual(me.body, res.body.user);
});

test("me rejects missing, invalid, and expired tokens", async () => {
  assert.equal((await request("/api/auth/me")).status, 401);
  assert.equal(
    (
      await request("/api/auth/me", {
        headers: { authorization: "Bearer not-a-token" },
      })
    ).status,
    401
  );

  const expired = jwt.sign(
    { id: String(admin._id), tokenVersion: admin.tokenVersion },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: -10 }
  );
  assert.equal(
    (
      await request("/api/auth/me", {
        headers: { authorization: `Bearer ${expired}` },
      })
    ).status,
    401
  );

  const badId = jwt.sign(
    { id: "not-an-id", tokenVersion: admin.tokenVersion },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: "12h" }
  );
  assert.equal(
    (
      await request("/api/auth/me", {
        headers: { authorization: `Bearer ${badId}` },
      })
    ).status,
    401
  );
});

test("tokenVersion bump invalidates old tokens", async () => {
  const login = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: admin.email, password }),
  });
  const oldToken = login.body.token;

  admin.tokenVersion += 1;
  await admin.save();

  const stale = await request("/api/auth/me", {
    headers: { authorization: `Bearer ${oldToken}` },
  });
  assert.equal(stale.status, 401);

  const relogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: admin.email, password }),
  });
  const fresh = await request("/api/auth/me", {
    headers: { authorization: `Bearer ${relogin.body.token}` },
  });
  assert.equal(fresh.status, 200);
});

test("logout invalidates existing tokens and new login works", async () => {
  const versionBefore = admin.tokenVersion;
  const login = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: admin.email, password }),
  });
  const token = login.body.token;

  const res = await request("/api/auth/logout", {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { message: "Logged out" });

  admin = await User.findById(admin._id);
  assert.equal(admin.tokenVersion, versionBefore + 1);

  const stale = await request("/api/auth/me", {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(stale.status, 401);

  const relogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: admin.email, password }),
  });
  assert.equal(relogin.status, 200);

  const fresh = await request("/api/auth/me", {
    headers: { authorization: `Bearer ${relogin.body.token}` },
  });
  assert.equal(fresh.status, 200);
});

test("inactive user cannot login and existing token is rejected", async () => {
  const login = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: admin.email, password }),
  });
  const token = login.body.token;

  admin.isActive = false;
  await admin.save();

  const blocked = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: admin.email, password }),
  });
  assert.equal(blocked.status, 401);

  const stale = await request("/api/auth/me", {
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(stale.status, 401);
});

test("requireRole enforces admin > manager > cashier", () => {
  const middleware = requireRole("manager");
  const run = (role) => {
    let status;
    let passed = false;
    middleware(
      { user: { role } },
      {
        status(code) {
          status = code;
          return this;
        },
        json() {},
      },
      () => {
        passed = true;
      }
    );
    return { status, passed };
  };

  assert.equal(run("admin").passed, true);
  assert.equal(run("manager").passed, true);
  assert.equal(run("cashier").status, 403);
  assert.throws(() => requireRole("owner"));
});

test("login is rate limited", async () => {
  let limited = false;
  for (let i = 0; i < 20; i += 1) {
    const res = await request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: admin.email, password: "wrong-password" }),
    });
    if (res.status === 429) {
      limited = true;
      assert.deepEqual(res.body, {
        message: "Too many login attempts, try again later",
      });
      break;
    }
  }
  assert.equal(limited, true);
});
