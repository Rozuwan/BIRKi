require("dotenv").config();
const PORT = process.env.PORT;
const connectDB = require("./src/database/db");

const JWT_SECRET_PLACEHOLDERS = new Set([
  "change-me",
  "changeme",
  "change_me",
  "secret",
  "test-jwt-secret",
]);

const validateJwtSecret = (secret) => {
  const value = typeof secret === "string" ? secret.trim() : "";
  if (
    Buffer.byteLength(value, "utf8") < 32 ||
    JWT_SECRET_PLACEHOLDERS.has(value.toLowerCase())
  ) {
    throw new Error("JWT_SECRET must be a random value of at least 32 bytes");
  }
};

const startServer = async () => {
  try {
    validateJwtSecret(process.env.JWT_SECRET);
    const app = require("./src/app");
    await connectDB();
    app.listen(PORT, () => {
      console.log(`Server is running at port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};
startServer();
