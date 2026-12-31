const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const userModel = require("../models/user.model");

const DUMMY_PASSWORD_HASH =
  "$2b$12$6ePJpOU1MJMcrSsuM2M/7ehfUP4mlfyyRNkI2ENgaX.67K3O7bkHu";

/* data sanitization: returns a new object containing only selected information. */
const safeUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
});

// login
const login = async (req, res) => {
  const { email, password } = req.body || {};
  // Error handling => checks email,password type and trim
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password
  ) {
    return res.status(400).json({
      message: "Email and password are required",
    });
  }

  // checks existing user
  const user = await userModel.findOne({ email: email.trim().toLowerCase() });
  const passwordMatches = await bcrypt.compare(
    password,
    user?.passwordHash || DUMMY_PASSWORD_HASH,
  );
  if (!user || !passwordMatches || !user.isActive) {
    return res.status(401).json({ message: "Invalid email or password" });
  }

  const secret = process.env.JWT_SECRET;

  if (!secret) throw new Error("JWT_SECRET is not set");

  // Created verified token and token version
  const token = jwt.sign(
    {
      id: String(user._id),
      tokenVersion: user.tokenVersion,
    },
    secret,
    { algorithm: "HS256", expiresIn: "12h" },
  );

  // returns token and user
  res.json({
    token,
    user: safeUser(user),
  });
};

// returns the information of whoever is currently logged in.
// Session restoration
const me = (req, res) => {
  res.json(safeUser(req.user));
};

// logout => increment tokenVersion invalidates existing tokens
// shortcut: logs out all sessions/devices for this user; add a per-token denylist later if needed.
const logout = async (req, res) => {
  await userModel.updateOne(
    { _id: req.user._id },
    { $inc: { tokenVersion: 1 } },
  );

  res.json({ message: "Logged out" });
};

module.exports = { login, me, logout };
