const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const userModel = require("../models/user.model");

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
  // Error handling => verify loggedin user
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }
  // Error handling => Reject inactive user
  if (!user.isActive) {
    return res.status(401).json({ message: "Account is inactive" });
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

module.exports = { login, me };
