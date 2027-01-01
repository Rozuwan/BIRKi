const categoryModel = require("../models/category.model");
const productModel = require("../models/product.model");

// data sanitization
const safeCategory = (category) => ({
  id: String(category._id),
  name: category.name,
  isActive: category.isActive,
});

// list categories
const listCategories = async (req, res) => {
  const categories = await categoryModel.find().sort({ name: 1 });
  res.json(categories.map(safeCategory));
};

// create category (manager+)
const createCategory = async (req, res) => {
  const { name } = req.body || {};
  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ message: "Name is required" });
  }

  try {
    const category = await categoryModel.create({ name: name.trim() });
    res.status(201).json(safeCategory(category));
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: "Category name already exists" });
    }
    throw err;
  }
};

// update whitelisted category fields (manager+)
const updateCategory = async (req, res) => {
  const body = req.body || {};
  const category = await categoryModel
    .findById(req.params.id)
    .catch(() => null);
  if (!category) {
    return res.status(404).json({ message: "Category not found" });
  }

  if ("name" in body) {
    if (typeof body.name !== "string" || !body.name.trim()) {
      return res.status(400).json({ message: "Name is required" });
    }
    category.name = body.name.trim();
  }

  if ("isActive" in body) {
    if (typeof body.isActive !== "boolean") {
      return res.status(400).json({ message: "isActive must be a boolean" });
    }
    if (
      body.isActive === false &&
      (await productModel.exists({ category: category._id, isActive: true }))
    ) {
      return res
        .status(409)
        .json({ message: "Category has active products" });
    }
    category.isActive = body.isActive;
  }

  try {
    await category.save();
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: "Category name already exists" });
    }
    throw err;
  }
  res.json(safeCategory(category));
};

// deactivate category (no hard delete)
const deactivateCategory = async (req, res) => {
  const category = await categoryModel
    .findById(req.params.id)
    .catch(() => null);
  if (!category) {
    return res.status(404).json({ message: "Category not found" });
  }

  if (await productModel.exists({ category: category._id, isActive: true })) {
    return res.status(409).json({ message: "Category has active products" });
  }

  category.isActive = false;
  await category.save();
  res.json(safeCategory(category));
};

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deactivateCategory,
};
