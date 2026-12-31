// Creates the single admin account and default store settings once, prompting for admin details if missing. Safe to re-run.
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const User = require("../models/user.model");
const Settings = require("../models/settings.model");
const { createPrompt } = require("../utils/prompt");

async function ensureSeed({ name = "Admin", email, password } = {}) {
  let adminCreated = false;

  if (!(await User.exists({ role: "admin" }))) {
    if (typeof name !== "string" || !name.trim()) {
      throw new Error("Admin name is required");
    }
    if (typeof email !== "string" || !email.trim()) {
      throw new Error("Admin email is required");
    }
    if (typeof password !== "string" || password.length < 8) {
      throw new Error("Admin password must be at least 8 characters");
    }
    if (bcrypt.truncates(password)) {
      throw new Error("Admin password must be at most 72 bytes");
    }

    try {
      await User.create({
        name: name.trim(),
        email,
        passwordHash: password,
        role: "admin",
      });
    } catch (err) {
      if (err?.code === 11000) {
        throw new Error("Admin email is already used by another account");
      }
      throw err;
    }
    adminCreated = true;
  }

  let settingsCreated = false;
  if (!(await Settings.exists({ key: "store" }))) {
    try {
      await Settings.create({ key: "store" });
      settingsCreated = true;
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }

  return { adminCreated, settingsCreated };
}

async function main() {
  require("dotenv").config();
  const connectDB = require("../database/db");

  await connectDB();
  await Promise.all([User.init(), Settings.init()]);

  let prompt;
  let credentials;
  if (!(await User.exists({ role: "admin" }))) {
    prompt = createPrompt();
    try {
      const name =
        (await prompt.ask("Admin name [Admin]: ")).trim() || "Admin";
      const email = (await prompt.ask("Admin email: ")).trim();
      const password = await prompt.askHidden("Admin password (min 8, max 72 bytes): ");
      credentials = { name, email, password };
    } finally {
      prompt.close();
    }
  }

  const { adminCreated, settingsCreated } = await ensureSeed(credentials);

  console.log(
    adminCreated
      ? "Admin account created."
      : "Admin account already exists; skipped.",
  );
  console.log(
    settingsCreated
      ? "Default store settings created."
      : "Store settings already exist; skipped.",
  );
}

if (require.main === module) {
  main()
    .catch((err) => {
      console.error("Seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
}

module.exports = { ensureSeed };
