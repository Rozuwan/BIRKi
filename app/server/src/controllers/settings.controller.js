const settingsModel = require("../models/settings.model");

const safeSettings = (settings) => ({
  storeName: settings.storeName,
  address: settings.address,
  phone: settings.phone,
  email: settings.email,
  receiptSettings: {
    footerMessage: settings.receiptSettings?.footerMessage || "",
  },
});

// returns the single store settings document, creating the default if absent
const getSettings = async (req, res) => {
  const settings = await settingsModel.findOneAndUpdate(
    { key: "store" },
    { $setOnInsert: { key: "store" } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  res.json(safeSettings(settings));
};

// updates only whitelisted store and receipt fields
const updateSettings = async (req, res) => {
  const body = req.body || {};
  const update = {};

  for (const field of ["storeName", "address", "phone", "email"]) {
    if (field in body) {
      if (typeof body[field] !== "string") {
        return res.status(400).json({ message: `${field} must be a string` });
      }
      update[field] = body[field].trim();
    }
  }

  if ("receiptSettings" in body) {
    const receipt = body.receiptSettings;
    if (typeof receipt !== "object" || receipt === null || Array.isArray(receipt)) {
      return res
        .status(400)
        .json({ message: "receiptSettings must be an object" });
    }
    if ("footerMessage" in receipt) {
      if (typeof receipt.footerMessage !== "string") {
        return res
          .status(400)
          .json({ message: "receiptSettings.footerMessage must be a string" });
      }
      update["receiptSettings.footerMessage"] = receipt.footerMessage.trim();
    }
  }

  if (Object.keys(update).length === 0) {
    return res
      .status(400)
      .json({ message: "No settings fields provided" });
  }

  const settings = await settingsModel.findOneAndUpdate(
    { key: "store" },
    { $set: update },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );
  res.json(safeSettings(settings));
};

module.exports = { getSettings, updateSettings };
