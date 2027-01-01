const express = require("express");

const authRoutes = require("./routes/auth.route");
const usersRoutes = require("./routes/users.route");
const settingsRoutes = require("./routes/settings.route");
const categoriesRoutes = require("./routes/categories.route");
const productsRoutes = require("./routes/products.route");

const app = express();

// Configure trusted proxies so Express can identify the client's real IP address for rate limiting.
const trustProxy = process.env.TRUST_PROXY?.trim();
if (trustProxy) {
  app.set(
    "trust proxy",
    /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy,
  );
} else {
  app.set("trust proxy", "loopback");
}

app.use(express.json());

// default auth route
app.use("/api/auth", authRoutes);

// users route
app.use("/api/users", usersRoutes);

// settings route
app.use("/api/settings", settingsRoutes);

// categories route
app.use("/api/categories", categoriesRoutes);

// products route
app.use("/api/products", productsRoutes);

// Error handling => unknown routes
app.use((req, res) => {
  res.status(404).json({ message: "Not found" });
});
// Error handling => backend error sends response to frontend
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON" });
  }
  console.error(err);
  return res.status(500).json({ message: "Server error" });
});

module.exports = app;
