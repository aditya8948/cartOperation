const User = require('../models/User');
const Cart = require('../models/Cart');
const HttpError = require('../utils/httpError');
const { validateObjectId } = require('../utils/formatters');

/**
 * Create a user and initialize their single 1-to-1 empty cart.
 */
async function createUser(req, res) {
  const { name, email } = req.body || {};

  const user = await User.create({ name, email });
  // Initialize 1-to-1 cart relationship immediately on user creation
  const cart = await Cart.create({ userId: user._id, items: [] });

  return res.status(201).json({
    user,
    cart,
  });
}

/**
 * List all users.
 */
async function getUsers(_req, res) {
  const users = await User.find().sort({ createdAt: -1 });
  return res.json({ users });
}

/**
 * Fetch a single user with their 1-to-1 cart and 1-to-many orders populated.
 */
async function getUserById(req, res) {
  const { userId } = req.params;
  validateObjectId(userId, 'userId');

  const user = await User.findById(userId)
    .populate({
      path: 'cart',
      populate: { path: 'items.productId', select: 'title price imageUrl' },
    })
    .populate({
      path: 'orders',
      options: { sort: { createdAt: -1 } },
    });

  if (!user) {
    throw new HttpError(404, 'User not found');
  }

  return res.json({ user });
}

module.exports = {
  createUser,
  getUsers,
  getUserById,
};
