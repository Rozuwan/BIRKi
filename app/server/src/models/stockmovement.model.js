const mongoose = require("mongoose");

// records every stock change for a product (what changed, how much, by whom, and the stock left after)
const isManual = function () {
  return this.type === "manual_in" || this.type === "manual_out";
};

const stockMovementSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },

    type: {
      type: String,
      required: true,
      enum: ["opening", "sale", "cancel", "manual_in", "manual_out"],
    },

    quantityDelta: {
      type: Number,
      required: true,
      validate: { validator: Number.isInteger, message: "Must be an integer" },
    },

    reason: {
      type: String,
      trim: true,
      required: isManual,
    },

    clientRequestId: {
      type: String,
      trim: true,
      required: isManual,
    },

    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bill",
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },

    stockAfter: {
      type: Number,
      required: true,
      min: 0,
      validate: { validator: Number.isInteger, message: "Must be an integer" },
    },
  },
  { timestamps: true },
);

stockMovementSchema.index(
  { clientRequestId: 1 },
  {
    unique: true,
    partialFilterExpression: { clientRequestId: { $type: "string" } },
  },
);

const stockMovementModel = mongoose.model("StockMovement", stockMovementSchema);

module.exports = stockMovementModel;
