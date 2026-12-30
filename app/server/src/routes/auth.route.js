const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { login, me, logout } = require("../controllers/auth.controller");
const { authenticate } = require("../middleware/auth.middleware");

const router = express.Router();

// shortcut: in-memory limiter resets on restart and is per process; use a shared store when scaling.

//  rate-limited to 10 requests / 15 min per IP
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { message: "Too many login attempts, try again later" },
});

// login Route
router.post("/login", loginLimiter, login);

router.get("/me", authenticate, me);

// logout Route
router.post("/logout", authenticate, logout);

module.exports = router;
