const express = require("express");
const { authenticate, requireRole } = require("../middleware/auth.middleware");
const { listUsers, createUser } = require("../controllers/users.controller");

const router = express.Router();

// Ensure only authenticated admin can access user management routes.
router.use(authenticate, requireRole("admin"));

router.get("/", listUsers);
router.post("/", createUser);

module.exports = router;
