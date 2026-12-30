const jwt = require("jsonwebtoken");
const userModel = require("../models/user.model");

const ROLE_RANK = { cashier: 1, manager: 2, admin: 3 };

// MAIN AUTH MIDDLEWARE
const authenticate = async (req, res, next) => {
  // token header from frontend
  const [scheme, token] = (req.headers.authorization || "").split(" ");

  // Error handling => checks weather token exists
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({
      message: "Authentication required",
    });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");

  // verifies jtw token (signature,expiration,token)
  let payload;
  try {
    payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }

  // Find user in db
  const user = payload.id
    ? await userModel.findById(payload.id).catch(() => null)
    : null;
  //Error Handling: if user is not active and dosent match payload token version then send error
  if (!user?.isActive || payload.tokenVersion !== user.tokenVersion) {
    return res.status(401).json({
      message: "Invalid or expired token",
    });
  }

  req.user = user;
  next();
};

// Authorization logic for role (cashier manager and admin)
const requireRole = (minimumRole) => {
  if (!ROLE_RANK[minimumRole]) {
    throw new Error(`Unknown role: ${minimumRole}`);
  }
  // Checks rank
  return (req, res, next) => {
    // Error handling
    if (!req.user) {
      return res.status(401).json({
        message: "Authentication required",
      });
    }

    const userRank = ROLE_RANK[req.user.role];
    const requiredRank = ROLE_RANK[minimumRole];

    if (!userRank || userRank < requiredRank) {
      return res.status(403).json({
        message: "Forbidden",
      });
    }

    next();
  };
};

module.exports = { authenticate, requireRole };
