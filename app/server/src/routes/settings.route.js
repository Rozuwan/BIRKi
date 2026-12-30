const express = require("express");
const { authenticate, requireRole } = require("../middleware/auth.middleware");
const {
  getSettings,
  updateSettings,
} = require("../controllers/settings.controller");

const router = express.Router();

router.get("/", authenticate, getSettings);
router.put("/", authenticate, requireRole("admin"), updateSettings);

module.exports = router;
