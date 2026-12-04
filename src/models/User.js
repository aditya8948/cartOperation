const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'User name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'User email is required'],
      unique: true,
      lowercase: true,
      trim: true,
    },
  },
  {
    timestamps: true,
    id: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// One-to-One: one user has one cart
userSchema.virtual('cart', {
  ref: 'Cart',
  localField: '_id',
  foreignField: 'userId',
  justOne: true,
});

// One-to-Many: one user can have many orders
userSchema.virtual('orders', {
  ref: 'Order',
  localField: '_id',
  foreignField: 'userId',
});

const User = mongoose.model('User', userSchema);

module.exports = User;
