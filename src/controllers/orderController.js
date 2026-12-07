const Cart = require('../models/Cart');
const Order = require('../models/Order');
const HttpError = require('../utils/httpError');
const { roundCurrency, validateObjectId } = require('../utils/formatters');

const ORDER_POPULATE = [
  { path: 'userId', select: 'name email' },
  { path: 'items.productId', select: 'title price imageUrl' },
];

/**
 * Format an Order document into a clean object for API responses and the Orders page.
 * @param {import('mongoose').Document} order
 */
function formatOrderResponse(order) {
  const items = [];

  for (const item of order.items) {
    let productId = item.productId;
    let imageUrl = item.imageUrl || '';

    if (item.productId && item.productId._id) {
      productId = item.productId._id;
      if (!imageUrl) {
        imageUrl = item.productId.imageUrl || '';
      }
    }

    items.push({
      productId,
      title: item.title,
      price: item.price,
      imageUrl,
      quantity: item.quantity,
      subtotal: roundCurrency(item.price * item.quantity),
    });
  }

  let user = { _id: order.userId };
  if (order.userId && order.userId._id) {
    user = {
      _id: order.userId._id,
      name: order.userId.name,
      email: order.userId.email,
    };
  }

  let itemCount = 0;
  for (const item of items) {
    itemCount += item.quantity;
  }

  return {
    orderId: order._id,
    user,
    items,
    itemCount,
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
 * Place an order using all items in the user's cart, then empty the cart.
 */
async function placeOrder(req, res) {
  // Step 1: Find this user's cart and load product details for each item
  const cart = await Cart.findOne({ userId: req.user._id }).populate(
    'items.productId'
  );

  // Step 2: Do not allow placing an order if the cart is empty
  if (!cart || cart.items.length === 0) {
    throw new HttpError(400, 'Cart is empty. Add items before placing an order.');
  }

  // Step 3: Copy cart items into order items and add up totalAmount
  const orderItems = [];
  let totalAmount = 0;

  for (const cartItem of cart.items) {
    const product = cartItem.productId;

    if (!product) {
      throw new HttpError(
        400,
        'One or more products in your cart no longer exist. Please refresh your cart.'
      );
    }

    orderItems.push({
      productId: product._id,
      title: product.title,
      price: product.price,
      imageUrl: product.imageUrl || '',
      quantity: cartItem.quantity,
    });

    totalAmount += product.price * cartItem.quantity;
  }

  totalAmount = roundCurrency(totalAmount);

  // Step 4: Save the new order with the user's ID in the Orders collection
  const createdOrder = await Order.create({
    userId: req.user._id,
    items: orderItems,
    totalAmount,
  });

  // Step 5: Empty the user's cart after the order is saved
  cart.items = [];
  await cart.save();

  // Step 6: Populate user & product details for the response
  await createdOrder.populate(ORDER_POPULATE);

  return res.status(201).json({
    message: 'Order placed successfully',
    order: formatOrderResponse(createdOrder),
    cartCleared: true,
  });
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
