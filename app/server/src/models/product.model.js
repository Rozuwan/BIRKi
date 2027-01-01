const mongoose = require("mongoose");

const integer = { validator: Number.isInteger, message: "Must be an integer" };

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    sku: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Category",
      required: true,
    },

    costPrice: {
      type: Number,
      required: true,
      min: 0,
      validate: integer,
    },

    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
      validate: integer,
    },

    stock: {
      type: Number,
      default: 0,
      min: 0,
      validate: integer,
    },

    lowStockThreshold: {
      type: Number,
      default: 10,
      min: 0,
      validate: integer,
    },

    imageUrl: {
      type: String,
      trim: true,
    },

    imageFileId: {
      type: String,
      trim: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true },
);

const productModel = mongoose.model("Product", productSchema);

module.exports = productModel;
