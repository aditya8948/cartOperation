const Cart = require('../models/Cart');
const Order = require('../models/Order');
const Product = require('../models/Product');
const HttpError = require('../utils/httpError');
const { roundCurrency, validateObjectId } = require('../utils/formatters');

const ORDER_POPULATE = [
  { path: 'userId', select: 'name email' },
  { path: 'items.productId', select: 'title price imageUrl' },
];

/**
 * Format an Order document into a presentation-ready payload for the Orders page.
 * @param {import('mongoose').Document} order
 */
function formatOrderResponse(order) {
  const items = order.items.map((item) => {
    const productObj =
      item.productId && typeof item.productId === 'object' && item.productId._id
        ? item.productId
        : null;

    return {
      productId: productObj ? productObj._id : item.productId,
      title: item.title,
      price: item.price,
      imageUrl: item.imageUrl || productObj?.imageUrl || '',
      quantity: item.quantity,
      subtotal: roundCurrency(item.price * item.quantity),
    };
  });

  const userObj =
    order.userId && typeof order.userId === 'object' && order.userId._id
      ? order.userId
      : null;

  return {
    orderId: order._id,
    user: userObj
      ? { _id: userObj._id, name: userObj.name, email: userObj.email }
      : { _id: order.userId },
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    totalAmount: order.totalAmount,
    status: order.status,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

/**
 * Retrieve all orders belonging to a specific user and console.log them.
 * @param {string|import('mongoose').Types.ObjectId} userId
 * @returns {Promise<Array>}
 */
async function getUserOrders(userId) {
  validateObjectId(String(userId), 'userId');

  const orders = await Order.find({ userId })
    .sort({ createdAt: -1 })
    .populate(ORDER_POPULATE);

  console.log(
    `Orders for user ${userId}:`,
    JSON.stringify(orders.map(formatOrderResponse), null, 2)
  );

  return orders;
}

/**
 * Place an order from all items in the user's cart, then empty the cart.
 */
async function placeOrder(req, res) {
  // Atomically claim non-empty cart items and empty the cart to prevent double-order races
  const previousCart = await Cart.findOneAndUpdate(
    { userId: req.user._id, 'items.0': { $exists: true } },
    { $set: { items: [] } },
    { returnDocument: 'before' }
  );

  if (!previousCart || previousCart.items.length === 0) {
    throw new HttpError(400, 'Cart is empty. Add items before placing an order.');
  }

  try {
    const productIds = previousCart.items.map((item) => item.productId);
    const products = await Product.find({ _id: { $in: productIds } });
    const productMap = new Map(products.map((p) => [String(p._id), p]));

    const orderItems = previousCart.items.map((cartItem) => {
      const product = productMap.get(String(cartItem.productId));
      if (!product) {
        throw new HttpError(
          400,
          'One or more products in your cart no longer exist. Please refresh your cart.'
        );
      }

      return {
        productId: product._id,
        title: product.title,
        price: product.price,
        imageUrl: product.imageUrl || '',
        quantity: cartItem.quantity,
      };
    });

    const totalAmount = roundCurrency(
      orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0)
    );

    const createdOrder = await Order.create({
      userId: req.user._id,
      items: orderItems,
      totalAmount,
    });

    await createdOrder.populate(ORDER_POPULATE);

    return res.status(201).json({
      message: 'Order placed successfully',
      order: formatOrderResponse(createdOrder),
      cartCleared: true,
    });
  } catch (err) {
    // Restore original cart items if order creation did not succeed
    await Cart.updateOne(
      { userId: req.user._id, 'items.0': { $exists: false } },
      { $set: { items: previousCart.items } }
    );
    throw err;
  }
}

/**
 * Get all previous orders for the current user (ready for the orders page).
 */
async function getOrders(req, res) {
  const orders = await getUserOrders(req.user._id);
  const formattedOrders = orders.map(formatOrderResponse);
  const totalSpent = roundCurrency(
    formattedOrders.reduce((sum, order) => sum + order.totalAmount, 0)
  );

  return res.json({
    userId: req.user._id,
    orderCount: formattedOrders.length,
    totalSpent,
    orders: formattedOrders,
  });
}

/**
 * Get a single order belonging to the current user.
 */
async function getOrderById(req, res) {
  const { orderId } = req.params;
  validateObjectId(orderId, 'orderId');

  const order = await Order.findOne({ _id: orderId, userId: req.user._id }).populate(
    ORDER_POPULATE
  );

  if (!order) {
    throw new HttpError(404, 'Order not found');
  }

  return res.json({ order: formatOrderResponse(order) });
}

module.exports = {
  getUserOrders,
  placeOrder,
  getOrders,
  getOrderById,
};
