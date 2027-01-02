const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { login, me, logout } = require("../controllers/auth.controller");
const { authenticate } = require("../middleware/auth.middleware");

const router = express.Router();

// shortcut: in-memory limiter resets on restart and is per process; use a shared store when scaling.

const rateLimitMessage = {
  message: "Too many login attempts, try again later",
};

// 10 failed logins / 15 min per IP and per account

/* // Limits failed login attempts per client IP */
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: rateLimitMessage,
});

// Limits failed login attempts per email account
const loginAccountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: rateLimitMessage,
  skip: (req) =>
    typeof req.body?.email !== "string" || !req.body.email.trim(),
  keyGenerator: (req) => {
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    return email || "invalid-email";
  },
});

// login Route
router.post("/login", loginLimiter, loginAccountLimiter, login);

router.get("/me", authenticate, me);

// logout Route
router.post("/logout", authenticate, logout);

module.exports = router;
