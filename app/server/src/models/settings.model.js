const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "store",
      enum: ["store"],
    },
    storeName: {
      type: String,
      default: "",
      trim: true,
    },
    address: {
      type: String,
      default: "",
      trim: true,
    },
    phone: {
      type: String,
      default: "",
      trim: true,
    },
    email: {
      type: String,
      default: "",
      trim: true,
    },
    receiptSettings: {
      footerMessage: {
        type: String,
        default: "",
        trim: true,
      },
    },
  },
  { timestamps: true },
);

const settingsModel = mongoose.model("Settings", settingsSchema);

module.exports = settingsModel;
