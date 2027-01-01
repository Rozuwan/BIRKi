const mongoose = require("mongoose");
const categoryModel = require("../models/category.model");
const productModel = require("../models/product.model");
const stockMovementModel = require("../models/stockmovement.model");

const isNonNegInt = (value) => Number.isInteger(value) && value >= 0;

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* data sanitization: hides costPrice from cashiers. */
const safeProduct = (product, role) => {
  const view = {
    id: String(product._id),
    name: product.name,
    sku: product.sku,
    category: String(product.category),
    sellingPrice: product.sellingPrice,
    stock: product.stock,
    lowStockThreshold: product.lowStockThreshold,
    imageUrl: product.imageUrl,
    imageFileId: product.imageFileId,
    isActive: product.isActive,
  };
  if (role !== "cashier") view.costPrice = product.costPrice;
  return view;
};

const findCategory = async (id) => {
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) return null;
  return categoryModel.findById(id).catch(() => null);
};

// list products with search/category filters (cashiers always see active only)
const listProducts = async (req, res) => {
  const { search, category, includeInactive } = req.query;
  const filter = {};

  if (!(includeInactive === "true" && req.user.role !== "cashier")) {
    filter.isActive = true;
  }

  if (typeof category === "string" && category) {
    if (!mongoose.isValidObjectId(category)) {
      return res.status(400).json({ message: "Invalid category" });
    }
    filter.category = category;
  }

  if (typeof search === "string" && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ name: rx }, { sku: rx }];
  }

  const products = await productModel.find(filter).sort({ name: 1 });
  res.json(products.map((product) => safeProduct(product, req.user.role)));
};

// get single product (cashiers cannot see inactive products)
const getProduct = async (req, res) => {
  const product = await productModel
    .findById(req.params.id)
    .catch(() => null);
  if (!product || (req.user.role === "cashier" && !product.isActive)) {
    return res.status(404).json({ message: "Product not found" });
  }
  res.json(safeProduct(product, req.user.role));
};

// create product; optional opening stock is logged in one transaction
const createProduct = async (req, res) => {
  const body = req.body || {};
  const { name, sku, category, costPrice, sellingPrice } = body;

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ message: "Name is required" });
  }
  if (typeof sku !== "string" || !sku.trim()) {
    return res.status(400).json({ message: "SKU is required" });
  }
  if (!isNonNegInt(costPrice) || !isNonNegInt(sellingPrice)) {
    return res.status(400).json({
      message: "costPrice and sellingPrice must be non-negative integers",
    });
  }
  if ("stock" in body && !isNonNegInt(body.stock)) {
    return res
      .status(400)
      .json({ message: "stock must be a non-negative integer" });
  }
  if ("lowStockThreshold" in body && !isNonNegInt(body.lowStockThreshold)) {
    return res
      .status(400)
      .json({ message: "lowStockThreshold must be a non-negative integer" });
  }
  for (const field of ["imageUrl", "imageFileId"]) {
    if (field in body && typeof body[field] !== "string") {
      return res.status(400).json({ message: `${field} must be a string` });
    }
  }

  const categoryDoc = await findCategory(category);
  if (!categoryDoc) {
    return res.status(400).json({ message: "Valid category is required" });
  }
  if (!categoryDoc.isActive) {
    return res.status(400).json({ message: "Category is inactive" });
  }

  const openingStock = "stock" in body ? body.stock : 0;
  const fields = {
    name: name.trim(),
    sku: sku.trim().toUpperCase(),
    category: categoryDoc._id,
    costPrice,
    sellingPrice,
    stock: openingStock,
    lowStockThreshold:
      "lowStockThreshold" in body ? body.lowStockThreshold : 10,
  };
  for (const field of ["imageUrl", "imageFileId"]) {
    if (field in body) fields[field] = body[field].trim();
  }

  if (openingStock > 0) {
    const session = await mongoose.startSession();
    let product;
    try {
      await session.withTransaction(async () => {
        [product] = await productModel.create([fields], { session });
        await stockMovementModel.create(
          [
            {
              product: product._id,
              type: "opening",
              quantityDelta: openingStock,
              reason: "Opening stock",
              user: req.user._id,
              stockAfter: openingStock,
            },
          ],
          { session },
        );
      });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({ message: "SKU already exists" });
      }
      throw err;
    } finally {
      await session.endSession();
    }
    return res
      .status(201)
      .json(safeProduct(product, req.user.role));
  }

  try {
    const product = await productModel.create(fields);
    res.status(201).json(safeProduct(product, req.user.role));
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: "SKU already exists" });
    }
    throw err;
  }
};

// edit product; stock is never changed here
const updateProduct = async (req, res) => {
  const body = req.body || {};
  const product = await productModel
    .findById(req.params.id)
    .catch(() => null);
  if (!product) {
    return res.status(404).json({ message: "Product not found" });
  }

  if ("name" in body) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return res.status(400).json({ message: "Name is required" });
    }
    product.name = body.name.trim();
  }
  if ("sku" in body) {
    if (typeof body.sku !== "string" || !body.sku.trim()) {
      return res.status(400).json({ message: "SKU is required" });
    }
    product.sku = body.sku.trim().toUpperCase();
  }
  for (const field of ["costPrice", "sellingPrice", "lowStockThreshold"]) {
    if (field in body) {
      if (!isNonNegInt(body[field])) {
        return res
          .status(400)
          .json({ message: `${field} must be a non-negative integer` });
      }
      product[field] = body[field];
    }
  }
  for (const field of ["imageUrl", "imageFileId"]) {
    if (field in body) {
      if (typeof body[field] !== "string") {
        return res.status(400).json({ message: `${field} must be a string` });
      }
      product[field] = body[field].trim();
    }
  }
  if ("category" in body) {
    const categoryDoc = await findCategory(body.category);
    if (!categoryDoc) {
      return res.status(400).json({ message: "Valid category is required" });
    }
    if (product.isActive && !categoryDoc.isActive) {
      return res.status(400).json({ message: "Category is inactive" });
    }
    product.category = categoryDoc._id;
  }

  try {
    await product.save();
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: "SKU already exists" });
    }
    throw err;
  }
  res.json(safeProduct(product, req.user.role));
};

// deactivate product (no hard delete)
const deactivateProduct = async (req, res) => {
  const product = await productModel
    .findById(req.params.id)
    .catch(() => null);
  if (!product) {
    return res.status(404).json({ message: "Product not found" });
  }

  product.isActive = false;
  await product.save();
  res.json(safeProduct(product, req.user.role));
};

module.exports = {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deactivateProduct,
};
