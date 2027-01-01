const express = require("express");
const { authenticate, requireRole } = require("../middleware/auth.middleware");
const {
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  deactivateProduct,
} = require("../controllers/products.controller");

const router = express.Router();

router.use(authenticate);

router.get("/", listProducts);
router.get("/:id", getProduct);
router.post("/", requireRole("manager"), createProduct);
router.put("/:id", requireRole("manager"), updateProduct);
router.delete("/:id", requireRole("manager"), deactivateProduct);

module.exports = router;
