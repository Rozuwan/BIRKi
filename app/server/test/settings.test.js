const test = require("node:test");
const assert = require("node:assert/strict");
require("dotenv").config();

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const app = require("../src/app");
const User = require("../src/models/user.model");
const Settings = require("../src/models/settings.model");

const TEST_DB = "birki_settings_test";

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

const authHeaders = (user) => ({
  authorization: `Bearer ${tokenFor(user)}`,
});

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
  await Settings.init();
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

test("GET settings is admin only and creates default once", async () => {
  assert.equal((await request("/api/settings")).status, 401);

  for (const user of [manager, cashier]) {
    assert.equal(
      (
        await request("/api/settings", {
          headers: authHeaders(user),
        })
      ).status,
      403
    );
  }
  assert.equal(await Settings.countDocuments(), 0);

  const first = await request("/api/settings", {
    headers: authHeaders(admin),
  });
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, {
    storeName: "",
    address: "",
    phone: "",
    email: "",
    receiptSettings: { footerMessage: "" },
  });

  const second = await request("/api/settings", {
    headers: authHeaders(admin),
  });
  assert.equal(second.status, 200);
  assert.equal(await Settings.countDocuments(), 1);
});

test("PUT settings is admin only", async () => {
  const body = JSON.stringify({ storeName: "Shop" });
  assert.equal(
    (await request("/api/settings", { method: "PUT", body })).status,
    401
  );
  for (const user of [manager, cashier]) {
    const res = await request("/api/settings", {
      method: "PUT",
      headers: authHeaders(user),
      body,
    });
    assert.equal(res.status, 403);
  }
});

test("admin updates settings, trims values and ignores unknown fields", async () => {
  const res = await request("/api/settings", {
    method: "PUT",
    headers: authHeaders(admin),
    body: JSON.stringify({
      storeName: "  BIRKi Store ",
      address: " Kathmandu ",
      phone: " 9800000000 ",
      email: " store@example.com ",
      receiptSettings: { footerMessage: " Thank you " },
      key: "hacked",
    }),
  });
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, {
    storeName: "BIRKi Store",
    address: "Kathmandu",
    phone: "9800000000",
    email: "store@example.com",
    receiptSettings: { footerMessage: "Thank you" },
  });

  const dbDoc = await Settings.findOne({ key: "store" });
  assert.equal(dbDoc.storeName, "BIRKi Store");
  assert.equal(await Settings.countDocuments(), 1);

  const fetched = await request("/api/settings", {
    headers: authHeaders(admin),
  });
  assert.deepEqual(fetched.body, res.body);

  const forbidden = await request("/api/settings", {
    headers: authHeaders(cashier),
  });
  assert.equal(forbidden.status, 403);
});

test("partial update keeps other fields intact", async () => {
  const res = await request("/api/settings", {
    method: "PUT",
    headers: authHeaders(admin),
    body: JSON.stringify({ address: "Pokhara", receiptSettings: {} }),
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.storeName, "BIRKi Store");
  assert.equal(res.body.address, "Pokhara");
  assert.equal(res.body.receiptSettings.footerMessage, "Thank you");
});

test("PUT rejects invalid values and empty body without changing data", async () => {
  const put = (body) =>
    request("/api/settings", {
      method: "PUT",
      headers: authHeaders(admin),
      body: JSON.stringify(body),
    });

  for (const body of [
    {},
    { unknown: "x" },
    { storeName: 123 },
    { phone: null },
    { receiptSettings: "x" },
    { receiptSettings: null },
    { receiptSettings: [] },
    { receiptSettings: { footerMessage: 5 } },
  ]) {
    assert.equal((await put(body)).status, 400, JSON.stringify(body));
  }

  const current = await request("/api/settings", {
    headers: authHeaders(admin),
  });
  assert.equal(current.body.storeName, "BIRKi Store");
  assert.equal(current.body.address, "Pokhara");
});
