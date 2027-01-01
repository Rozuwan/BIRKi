const express = require("express");
const { authenticate, requireRole } = require("../middleware/auth.middleware");
const {
  listCategories,
  createCategory,
  updateCategory,
  deactivateCategory,
} = require("../controllers/categories.controller");

const router = express.Router();

router.use(authenticate);

router.get("/", listCategories);
router.post("/", requireRole("manager"), createCategory);
router.put("/:id", requireRole("manager"), updateCategory);
router.delete("/:id", requireRole("manager"), deactivateCategory);

module.exports = router;
