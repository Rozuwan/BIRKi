const test = require("node:test");
const assert = require("node:assert/strict");
require("dotenv").config();

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const app = require("../src/app");
const User = require("../src/models/user.model");
const Category = require("../src/models/category.model");
const Product = require("../src/models/product.model");
const StockMovement = require("../src/models/stockmovement.model");

const TEST_DB = "birki_catalog_test";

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
let drinks;
let snacks;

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
  await Promise.all([
    User.init(),
    Category.init(),
    Product.init(),
    StockMovement.init(),
  ]);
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

test("catalog routes enforce auth and roles", async () => {
  assert.equal((await request("/api/categories")).status, 401);
  assert.equal((await request("/api/products")).status, 401);

  const created = await request("/api/categories", {
    method: "POST",
    headers: authHeaders(manager),
    body: JSON.stringify({ name: "  Drinks " }),
  });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, {
    id: created.body.id,
    name: "Drinks",
    isActive: true,
  });
  drinks = created.body;

  const list = await request("/api/categories", {
    headers: authHeaders(cashier),
  });
  assert.equal(list.status, 200);
  assert.ok(list.body.some((category) => category.id === drinks.id));

  const forbidden = await request("/api/categories", {
    method: "POST",
    headers: authHeaders(cashier),
    body: JSON.stringify({ name: "Nope" }),
  });
  assert.equal(forbidden.status, 403);

  const productForbidden = await request("/api/products", {
    method: "POST",
    headers: authHeaders(cashier),
    body: JSON.stringify({
      name: "Nope",
      sku: "N-1",
      category: drinks.id,
      costPrice: 100,
      sellingPrice: 200,
    }),
  });
  assert.equal(productForbidden.status, 403);
});

test("categories: duplicates, rename, validation and deactivate", async () => {
  const duplicate = await request("/api/categories", {
    method: "POST",
    headers: authHeaders(manager),
    body: JSON.stringify({ name: " Drinks " }),
  });
  assert.equal(duplicate.status, 409);

  const created = await request("/api/categories", {
    method: "POST",
    headers: authHeaders(manager),
    body: JSON.stringify({ name: "Snacks" }),
  });
  assert.equal(created.status, 201);
  snacks = created.body;

  const renamed = await request(`/api/categories/${snacks.id}`, {
    method: "PUT",
    headers: authHeaders(manager),
    body: JSON.stringify({ name: "Munchies" }),
  });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, "Munchies");
  snacks = renamed.body;

  const duplicateRename = await request(`/api/categories/${snacks.id}`, {
    method: "PUT",
    headers: authHeaders(manager),
    body: JSON.stringify({ name: "Drinks" }),
  });
  assert.equal(duplicateRename.status, 409);

  const badActive = await request(`/api/categories/${snacks.id}`, {
    method: "PUT",
    headers: authHeaders(manager),
    body: JSON.stringify({ isActive: "no" }),
  });
  assert.equal(badActive.status, 400);

  const missing = await request("/api/categories/not-an-id", {
    method: "PUT",
    headers: authHeaders(manager),
    body: JSON.stringify({ name: "Whatever" }),
  });
  assert.equal(missing.status, 404);

  const temp = await request("/api/categories", {
    method: "POST",
    headers: authHeaders(manager),
    body: JSON.stringify({ name: "Empty" }),
  });
  const removed = await request(`/api/categories/${temp.body.id}`, {
    method: "DELETE",
    headers: authHeaders(manager),
  });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.isActive, false);
});

test("products: create, opening stock, validation, duplicate SKU and edit", async () => {
  const created = await request("/api/products", {
    method: "POST",
    headers: authHeaders(manager),
    body: JSON.stringify({
      name: " Black Beans ",
      sku: " bb-01 ",
      category: drinks.id,
      costPrice: 4500,
      sellingPrice: 5000,
      stock: 7,
    }),
  });
  assert.equal(created.status, 201);
  assert.deepEqual(created.body, {
    id: created.body.id,
    name: "Black Beans",
    sku: "BB-01",
    category: drinks.id,
    costPrice: 4500,
    sellingPrice: 5000,
    stock: 7,
    lowStockThreshold: 10,
    isActive: true,
  });

  const movements = await StockMovement.find({ product: created.body.id });
  assert.equal(movements.length, 1);
  assert.equal(movements[0].type, "opening");
  assert.equal(movements[0].quantityDelta, 7);
  assert.equal(movements[0].stockAfter, 7);
  assert.equal(movements[0].reason, "Opening stock");
  assert.equal(String(movements[0].user), String(manager._id));

  const noStock = await request("/api/products", {
    method: "POST",
    headers: authHeaders(manager),
    body: JSON.stringify({
      name: "Water",
      sku: "W-1",
      category: snacks.id,
      costPrice: 500,
      sellingPrice: 1000,
    }),
  });
  assert.equal(noStock.status, 201);
  assert.equal(noStock.body.stock, 0);
  assert.equal(
    await StockMovement.countDocuments({ product: noStock.body.id }),
    0
  );

  const duplicate = await request("/api/products", {
    method: "POST",
    headers: authHeaders(manager),
    body: JSON.stringify({
      name: "Copy",
      sku: "bb-01",
      category: drinks.id,
      costPrice: 1,
      sellingPrice: 2,
    }),
  });
  assert.equal(duplicate.status, 409);

  const invalidBodies = [
    { sku: "X-1", category: drinks.id, costPrice: 1, sellingPrice: 2 },
    { name: "X", category: drinks.id, costPrice: 1, sellingPrice: 2 },
    {
      name: "X",
      sku: "X-1",
      category: drinks.id,
      costPrice: 1.5,
      sellingPrice: 2,
    },
    {
      name: "X",
      sku: "X-1",
      category: drinks.id,
      costPrice: -1,
      sellingPrice: 2,
    },
    {
      name: "X",
      sku: "X-1",
      category: drinks.id,
      costPrice: 1,
      sellingPrice: 2,
      stock: 1.5,
    },
    {
      name: "X",
      sku: "X-1",
      category: "not-an-id",
      costPrice: 1,
      sellingPrice: 2,
    },
    {
      name: "X",
      sku: "X-1",
      category: "507f1f77bcf86cd799439011",
      costPrice: 1,
      sellingPrice: 2,
    },
  ];
  for (const body of invalidBodies) {
    const res = await request("/api/products", {
      method: "POST",
      headers: authHeaders(manager),
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 400);
  }

  const edited = await request(`/api/products/${created.body.id}`, {
    method: "PUT",
    headers: authHeaders(manager),
    body: JSON.stringify({ name: "Black Beans", stock: 999 }),
  });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.stock, 7);
  assert.equal(
    await StockMovement.countDocuments({ product: created.body.id }),
    1
  );

  const duplicateSku = await request(`/api/products/${created.body.id}`, {
    method: "PUT",
    headers: authHeaders(manager),
    body: JSON.stringify({ sku: "W-1" }),
  });
  assert.equal(duplicateSku.status, 409);

  assert.equal(
    (await request("/api/products/not-an-id", {
      headers: authHeaders(manager),
    })).status,
    404
  );
  assert.equal(
    (await request("/api/products/not-an-id", {
      method: "PUT",
      headers: authHeaders(manager),
      body: JSON.stringify({ name: "Ghost" }),
    })).status,
    404
  );
});

test("inactive category is rejected on create and product move", async () => {
  const old = await request("/api/categories", {
    method: "POST",
    headers: authHeaders(manager),
    body: JSON.stringify({ name: "Old Stuff" }),
  });
  assert.equal(old.status, 201);

  const deactivated = await request(`/api/categories/${old.body.id}`, {
    method: "DELETE",
    headers: authHeaders(manager),
  });
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.body.isActive, false);

  const createInInactive = await request("/api/products", {
    method: "POST",
    headers: authHeaders(manager),
    body: JSON.stringify({
      name: "Stale",
      sku: "STALE-1",
      category: old.body.id,
      costPrice: 1,
      sellingPrice: 2,
    }),
  });
  assert.equal(createInInactive.status, 400);

  const existing = await Product.findOne({ sku: "BB-01" });
  const moveToInactive = await request(`/api/products/${existing._id}`, {
    method: "PUT",
    headers: authHeaders(manager),
    body: JSON.stringify({ category: old.body.id }),
  });
  assert.equal(moveToInactive.status, 400);
  assert.equal(String((await Product.findById(existing._id)).category), drinks.id);
});

test("category deactivation is blocked while active products exist", async () => {
  const blocked = await request(`/api/categories/${snacks.id}`, {
    method: "DELETE",
    headers: authHeaders(manager),
  });
  assert.equal(blocked.status, 409);

  const blockedUpdate = await request(`/api/categories/${snacks.id}`, {
    method: "PUT",
    headers: authHeaders(manager),
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(blockedUpdate.status, 409);

  const product = await Product.findOne({ sku: "W-1" });
  const removed = await request(`/api/products/${product._id}`, {
    method: "DELETE",
    headers: authHeaders(manager),
  });
  assert.equal(removed.status, 200);
  assert.equal(removed.body.isActive, false);

  const nowAllowed = await request(`/api/categories/${snacks.id}`, {
    method: "DELETE",
    headers: authHeaders(manager),
  });
  assert.equal(nowAllowed.status, 200);
  assert.equal(nowAllowed.body.isActive, false);
});

test("product list/detail hide costPrice and inactive products from cashiers", async () => {
  const product = await Product.findOne({ sku: "BB-01" });

  const managerList = await request("/api/products", {
    headers: authHeaders(manager),
  });
  assert.equal(managerList.status, 200);
  const managerItem = managerList.body.find((p) => p.id === String(product._id));
  assert.equal(managerItem.costPrice, 4500);

  const cashierList = await request("/api/products", {
    headers: authHeaders(cashier),
  });
  assert.equal(cashierList.status, 200);
  const cashierItem = cashierList.body.find((p) => p.id === String(product._id));
  assert.equal("costPrice" in cashierItem, false);

  const managerDetail = await request(`/api/products/${product._id}`, {
    headers: authHeaders(manager),
  });
  assert.equal(managerDetail.status, 200);
  assert.equal(managerDetail.body.costPrice, 4500);

  const cashierDetail = await request(`/api/products/${product._id}`, {
    headers: authHeaders(cashier),
  });
  assert.equal(cashierDetail.status, 200);
  assert.equal("costPrice" in cashierDetail.body, false);

  const search = await request("/api/products?search=black", {
    headers: authHeaders(cashier),
  });
  assert.equal(search.status, 200);
  assert.deepEqual(search.body.map((p) => p.sku), ["BB-01"]);

  const bySku = await request("/api/products?search=bb-01", {
    headers: authHeaders(cashier),
  });
  assert.equal(bySku.status, 200);
  assert.deepEqual(bySku.body.map((p) => p.sku), ["BB-01"]);

  const byCategory = await request(`/api/products?category=${drinks.id}`, {
    headers: authHeaders(cashier),
  });
  assert.equal(byCategory.status, 200);
  assert.deepEqual(byCategory.body.map((p) => p.sku), ["BB-01"]);

  assert.equal(
    (await request("/api/products?category=bad", {
      headers: authHeaders(manager),
    })).status,
    400
  );

  const deactivated = await request(`/api/products/${product._id}`, {
    method: "DELETE",
    headers: authHeaders(manager),
  });
  assert.equal(deactivated.status, 200);

  const cashierAfter = await request("/api/products", {
    headers: authHeaders(cashier),
  });
  assert.equal(
    cashierAfter.body.some((p) => p.sku === "BB-01"),
    false
  );

  const cashierIncludeInactive = await request(
    "/api/products?includeInactive=true",
    { headers: authHeaders(cashier) }
  );
  assert.equal(
    cashierIncludeInactive.body.some((p) => p.sku === "BB-01"),
    false
  );

  const managerIncludeInactive = await request(
    "/api/products?includeInactive=true",
    { headers: authHeaders(manager) }
  );
  assert.ok(managerIncludeInactive.body.some((p) => p.sku === "BB-01"));

  assert.equal(
    (await request(`/api/products/${product._id}`, {
      headers: authHeaders(cashier),
    })).status,
    404
  );
  assert.equal(
    (await request(`/api/products/${product._id}`, {
      headers: authHeaders(manager),
    })).status,
    200
  );
});
