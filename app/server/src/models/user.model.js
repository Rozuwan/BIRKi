const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

/*name,
email,
passwordHash(bcrypt),
role : (admin,manager,cashier),
isActive : (default=>true),
tokenVersion : (default=>0),
timestamp */

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    passwordHash: {
      type: String,
      required: true,
    },

    role: {
      type: String,
      required: true,
      enum: ["admin", "manager", "cashier"],
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true },
);

//userSchema => passwords to be automatically hashed before saving a user.
userSchema.pre("save", async function () {
  // Error handling 
  if (!this.isModified("passwordHash")) return;
  // hash password 
  this.passwordHash = await bcrypt.hash(this.passwordHash, 12);
});

const userModel = mongoose.model("User", userSchema);

module.exports = userModel;
