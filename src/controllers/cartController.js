const Cart = require('../models/Cart');
const Product = require('../models/Product');
const HttpError = require('../utils/httpError');
const {
  roundCurrency,
  validateObjectId,
  parseQuantity,
} = require('../utils/formatters');

/**
 * Fetch the single 1-to-1 cart for a user, creating it if it doesn't exist yet.
 * @param {import('mongoose').Types.ObjectId|string} userId
 */
async function getOrCreateCart(userId) {
  return Cart.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId, items: [] } },
    { upsert: true, returnDocument: 'after' }
  );
}

/**
 * Populate cart products, prune orphaned product refs, and compute totals.
 * @param {import('mongoose').Document} cart
 */
async function formatCartResponse(cart) {
  await cart.populate('items.productId', 'title price description imageUrl');

  const hasOrphans = cart.items.some((item) => !item.productId);
  if (hasOrphans) {
    cart.items = cart.items.filter((item) => item.productId);
    await cart.save();
  }

  let totalItems = 0;
  let totalAmount = 0;

  const items = cart.items.map((item) => {
    const product = item.productId;
    const subtotal = roundCurrency(product.price * item.quantity);
    totalItems += item.quantity;
    totalAmount += subtotal;

    return {
      productId: product._id,
      title: product.title,
      price: product.price,
      description: product.description,
      imageUrl: product.imageUrl,
      quantity: item.quantity,
      subtotal,
    };
  });

  return {
    cartId: cart._id,
    userId: cart.userId,
    items,
    totalItems,
    totalAmount: roundCurrency(totalAmount),
  };
}

/**
 * Get the current user's cart.
 */
async function getCart(req, res) {
  const cart = await getOrCreateCart(req.user._id);
  const formatted = await formatCartResponse(cart);
  return res.json(formatted);
}

/**
 * Add a product to the user's cart (or increment quantity if already present).
 */
async function addToCart(req, res) {
  const { productId, quantity, replaceQuantity } = req.body || {};
  validateObjectId(productId, 'productId');

  const qty = parseQuantity(quantity, { defaultValue: 1 });

  const product = await Product.findById(productId);
  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  const cart = await getOrCreateCart(req.user._id);
  const existingItem = cart.items.find((item) =>
    item.productId.equals(product._id)
  );

  if (existingItem) {
    existingItem.quantity = replaceQuantity ? qty : existingItem.quantity + qty;
  } else {
    cart.items.push({ productId: product._id, quantity: qty });
  }

  await cart.save();
  const formatted = await formatCartResponse(cart);
  return res.json(formatted);
}

/**
 * Shared helper to remove a product from the current user's cart and format the response.
 */
async function deleteCartProduct(userId, productId) {
  validateObjectId(productId, 'productId');

  const cart = await Cart.deleteItemFromCart(userId, productId);
  if (!cart) {
    throw new HttpError(404, 'Product not found in cart');
  }

  const formatted = await formatCartResponse(cart);
  return {
    message: 'Item removed from cart',
    ...formatted,
  };
}

/**
 * Update quantity of a specific item in the user's cart (0 removes the item).
 */
async function updateCartItem(req, res) {
  const { productId } = req.params;
  validateObjectId(productId, 'productId');

  const qty = parseQuantity(req.body?.quantity, { allowZero: true });
  if (qty === 0) {
    const response = await deleteCartProduct(req.user._id, productId);
    return res.json(response);
  }

  const cart = await Cart.findOne({ userId: req.user._id });
  if (!cart) {
    throw new HttpError(404, 'Product not found in cart');
  }

  const itemIndex = cart.items.findIndex((item) =>
    item.productId.equals(productId)
  );
  if (itemIndex === -1) {
    throw new HttpError(404, 'Product not found in cart');
  }

  cart.items[itemIndex].quantity = qty;
  await cart.save();
  const formatted = await formatCartResponse(cart);
  return res.json(formatted);
}

/**
 * Remove a specific product from the user's cart.
 * Accepts productId via route param, request body, or query string.
 */
async function removeFromCart(req, res) {
  const productId =
    req.params.productId || req.body?.productId || req.query?.productId;

  const response = await deleteCartProduct(req.user._id, productId);
  return res.json(response);
}

/**
 * Empty the user's cart, or delete a single item if productId is supplied.
 */
async function clearCart(req, res) {
  const hasBodyProductId =
    Boolean(req.body && typeof req.body === 'object') &&
    Object.prototype.hasOwnProperty.call(req.body, 'productId');
  const hasQueryProductId =
    Boolean(req.query && typeof req.query === 'object') &&
    Object.prototype.hasOwnProperty.call(req.query, 'productId');

  if (hasBodyProductId || hasQueryProductId) {
    const productId = hasBodyProductId ? req.body.productId : req.query.productId;
    const response = await deleteCartProduct(req.user._id, productId);
    return res.json(response);
  }

  const cart = await getOrCreateCart(req.user._id);
  cart.items = [];
  await cart.save();

  const formatted = await formatCartResponse(cart);
  return res.json({
    message: 'Cart cleared',
    ...formatted,
  });
}

module.exports = {
  getOrCreateCart,
  formatCartResponse,
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
};
