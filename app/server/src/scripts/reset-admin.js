// Resets the admin password from a hidden prompt (min 8 chars) and bumps tokenVersion so existing sessions end.
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/user.model");
const { createPrompt } = require("../utils/prompt");

async function resetAdminPassword(password) {
  if (typeof password !== "string" || password.length < 8) {
    throw new Error("Password must be at least 8 characters");
  }
  if (bcrypt.truncates(password)) {
    throw new Error("Password must be at most 72 bytes");
  }

  const admin = await User.findOne({ role: "admin" });
  if (!admin) {
    throw new Error("No admin account found. Run npm run seed first.");
  }

  admin.passwordHash = password;
  admin.tokenVersion += 1;
  await admin.save();
  return admin;
}

async function main() {
  require("dotenv").config();
  const connectDB = require("../database/db");

  await connectDB();
  await User.init();

  if (!(await User.exists({ role: "admin" }))) {
    throw new Error("No admin account found. Run npm run seed first.");
  }

  const prompt = createPrompt();
  try {
    const password = await prompt.askHidden("New admin password (min 8, max 72 bytes): ");
    await resetAdminPassword(password);
  } finally {
    prompt.close();
  }

  console.log("Admin password reset. Existing sessions invalidated.");
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("Reset failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { resetAdminPassword };
