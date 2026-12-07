const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
      default: 1,
    },
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    // Enforces One-to-One relationship: one user can have at most one cart
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    items: {
      type: [cartItemSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

/**
 * Atomically remove a product from a user's cart.
 * Returns the updated cart document, or null if the user has no cart or the item was absent.
 * @param {import('mongoose').Types.ObjectId|string} userId
 * @param {import('mongoose').Types.ObjectId|string} productId
 * @returns {Promise<import('mongoose').Document|null>}
 */
cartSchema.statics.deleteItemFromCart = function deleteItemFromCart(
  userId,
  productId
) {
  return this.findOneAndUpdate(
    { userId, 'items.productId': productId },
    { $pull: { items: { productId } } },
    { returnDocument: 'after' }
  );
};

const Cart = mongoose.model('Cart', cartSchema);

module.exports = Cart;
