const test = require("node:test");
const assert = require("node:assert/strict");
require("dotenv").config();

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const { PassThrough } = require("node:stream");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const app = require("../src/app");
const User = require("../src/models/user.model");
const Settings = require("../src/models/settings.model");
const { ensureSeed } = require("../src/scripts/seed");
const { resetAdminPassword } = require("../src/scripts/reset-admin");
const { createPrompt } = require("../src/utils/prompt");

const TEST_DB = "birki_seed_test";
const password = "adminpass123";

function testUri(uri) {
  const match = uri.match(/^(mongodb(?:\+srv)?:\/\/[^/]+)\/[^?]*(\?.*)?$/);
  assert.ok(match, "MONGODB_URI must include a database path");
  return `${match[1]}/${TEST_DB}${match[2] || ""}`;
}

let server;
let baseUrl;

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
  await Promise.all([User.init(), Settings.init()]);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test("hidden prompt does not echo the typed password", async () => {
  const input = new PassThrough();
  const output = new PassThrough();
  let written = "";
  output.on("data", (chunk) => {
    written += chunk.toString();
  });

  const prompt = createPrompt({ input, output });
  const namePromise = prompt.ask("Name: ");
  input.write("Admin\nsuper-secret\n");
  assert.equal(await namePromise, "Admin");
  const answer = await prompt.askHidden("Password: ");
  prompt.close();

  assert.equal(answer, "super-secret");
  assert.match(written, /Name: /);
  assert.match(written, /Password: /);
  assert.doesNotMatch(written, /super-secret/);
});

test("seed creates admin and default settings once", async () => {
  await assert.rejects(
    () => ensureSeed({ email: "admin@example.com", password: "short" }),
    /at least 8 characters/,
  );
  await assert.rejects(
    () => ensureSeed({ email: "admin@example.com", password: "a".repeat(73) }),
    /at most 72 bytes/,
  );

  const first = await ensureSeed({
    name: " Admin ",
    email: " Admin@Example.com ",
    password,
  });
  assert.deepEqual(first, { adminCreated: true, settingsCreated: true });

  const admin = await User.findOne({ role: "admin" });
  assert.equal(admin.name, "Admin");
  assert.equal(admin.email, "admin@example.com");
  assert.equal(admin.role, "admin");
  assert.equal(admin.isActive, true);
  assert.equal(admin.tokenVersion, 0);
  assert.equal(bcrypt.getRounds(admin.passwordHash), 12);
  assert.equal(await bcrypt.compare(password, admin.passwordHash), true);

  const settings = await Settings.findOne({ key: "store" });
  assert.equal(settings.storeName, "");
  assert.equal(settings.address, "");
  assert.equal(settings.phone, "");
  assert.equal(settings.email, "");
  assert.equal(settings.receiptSettings.footerMessage, "");
  assert.equal("footer" in settings.toObject(), false);
  await assert.rejects(
    () => Settings.create({}),
    (err) => err.code === 11000,
  );

  await Settings.updateOne(
    { key: "store" },
    {
      $set: {
        storeName: "BIRKi Store",
        email: "shop@example.com",
        "receiptSettings.footerMessage": "Thank you, visit again",
      },
    },
  );

  const second = await ensureSeed({
    email: "other@example.com",
    password: "otherpass123",
  });
  assert.deepEqual(second, { adminCreated: false, settingsCreated: false });
  assert.equal(await User.countDocuments({ role: "admin" }), 1);

  const unchangedAdmin = await User.findById(admin._id);
  assert.equal(unchangedAdmin.email, "admin@example.com");
  assert.equal(unchangedAdmin.tokenVersion, 0);
  assert.equal(await bcrypt.compare(password, unchangedAdmin.passwordHash), true);

  const unchangedSettings = await Settings.findOne({ key: "store" });
  assert.equal(unchangedSettings.storeName, "BIRKi Store");
  assert.equal(unchangedSettings.email, "shop@example.com");
  assert.equal(
    unchangedSettings.receiptSettings.footerMessage,
    "Thank you, visit again",
  );
});

test("reset-admin changes password, bumps tokenVersion and ends sessions", async () => {
  const login = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "admin@example.com", password }),
  });
  assert.equal(login.status, 200);
  const oldToken = login.body.token;

  await assert.rejects(
    () => resetAdminPassword("short"),
    /at least 8 characters/,
  );
  await assert.rejects(
    () => resetAdminPassword("a".repeat(73)),
    /at most 72 bytes/,
  );
  const before = await User.findOne({ role: "admin" });
  assert.equal(before.tokenVersion, 0);

  const admin = await resetAdminPassword("newpass1234");
  assert.equal(admin.tokenVersion, 1);
  assert.equal(bcrypt.getRounds(admin.passwordHash), 12);
  assert.equal(await bcrypt.compare("newpass1234", admin.passwordHash), true);

  const stale = await request("/api/auth/me", {
    headers: { authorization: `Bearer ${oldToken}` },
  });
  assert.equal(stale.status, 401);

  const oldLogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "admin@example.com", password }),
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "admin@example.com", password: "newpass1234" }),
  });
  assert.equal(newLogin.status, 200);
});
