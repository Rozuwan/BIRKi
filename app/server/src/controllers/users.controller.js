const bcrypt = require("bcryptjs");
const userModel = require("../models/user.model");

/* data sanitization: returns a new object containing only selected information. */
const safeUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
});

// list created user
const listUsers = async (req, res) => {
  const users = await userModel.find().sort({ createdAt: 1 });
  res.json(users.map(safeUser));
};

// create user (by admin)
const createUser = async (req, res) => {
  const { name, email, password, role } = req.body || {};

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    password.length < 8
  ) {
    return res.status(400).json({
      message: "Name, email and password (min 8) are required",
    });
  }
  if (bcrypt.truncates(password)) {
    return res.status(400).json({ message: "Password must be at most 72 bytes" });
  }
  if (role !== "manager" && role !== "cashier") {
    return res.status(400).json({ message: "Role must be manager or cashier" });
  }

  try {
    const user = await userModel.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash: password,
      role,
    });
    res.status(201).json(safeUser(user));
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ message: "Email already exists" });
    }
    throw err;
  }
};

// activate or deactivate a user (admin cannot be deactivated)
const setUserStatus = async (req, res) => {
  const { isActive } = req.body || {};
  if (typeof isActive !== "boolean") {
    return res.status(400).json({ message: "isActive must be a boolean" });
  }

  const user = await userModel.findById(req.params.id).catch(() => null);
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }
  if (user.role === "admin") {
    return res
      .status(409)
      .json({ message: "Admin account cannot be deactivated" });
  }

  user.isActive = isActive;
  if (!isActive) user.tokenVersion += 1;
  await user.save();
  res.json(safeUser(user));
};

// reset a user's password and end all their sessions (admin cannot be reset through API)
const resetUserPassword = async (req, res) => {
  const { password } = req.body || {};
  if (typeof password !== "string" || password.length < 8) {
    return res
      .status(400)
      .json({ message: "Password must be at least 8 characters" });
  }
  if (bcrypt.truncates(password)) {
    return res.status(400).json({ message: "Password must be at most 72 bytes" });
  }

  const user = await userModel.findById(req.params.id).catch(() => null);
  if (!user) {
    return res.status(404).json({ message: "User not found" });
  }
  if (user.role === "admin") {
    return res
      .status(409)
      .json({ message: "Admin password cannot be reset through API" });
  }

  user.passwordHash = password;
  user.tokenVersion += 1;
  await user.save();
  res.json(safeUser(user));
};

module.exports = {
  listUsers,
  createUser,
  setUserStatus,
  resetUserPassword,
};
