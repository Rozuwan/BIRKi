const express = require("express");
const { authenticate, requireRole } = require("../middleware/auth.middleware");
const {
  getSettings,
  updateSettings,
} = require("../controllers/settings.controller");

const router = express.Router();

// Ensure only authenticated admin can access setting routes.

router.use(authenticate, requireRole("admin"));

router.get("/", getSettings);
router.put("/", updateSettings);

module.exports = router;
