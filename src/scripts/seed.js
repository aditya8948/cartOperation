require('dotenv').config();
const { connectDB, disconnectDB } = require('../config/db');
const User = require('../models/User');
const Product = require('../models/Product');
const Cart = require('../models/Cart');
const Order = require('../models/Order');

/**
 * Seed sample user, products, and empty cart for quick manual API testing.
 */
async function seed() {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Order.deleteMany({}),
  ]);

  const user = await User.create({
    name: 'Alice Shopper',
    email: 'alice@example.com',
  });

  const cart = await Cart.create({ userId: user._id, items: [] });

  const products = await Product.insertMany([
    {
      title: 'Mechanical Keyboard',
      price: 79.99,
      description: 'Compact 75% tactile mechanical keyboard',
      imageUrl: 'https://example.com/images/keyboard.jpg',
      userId: user._id,
    },
    {
      title: 'Wireless Mouse',
      price: 39.5,
      description: 'Ergonomic wireless mouse',
      imageUrl: 'https://example.com/images/mouse.jpg',
      userId: user._id,
    },
    {
      title: 'USB-C Hub',
      price: 24.99,
      description: '7-in-1 aluminum USB-C adapter',
      imageUrl: 'https://example.com/images/hub.jpg',
      userId: user._id,
    },
  ]);

  console.log('Seed completed:');
  console.log('User:', { _id: user._id, name: user.name, email: user.email });
  console.log('Cart:', { _id: cart._id, userId: cart.userId });
  console.log(
    'Products:',
    products.map((p) => ({ _id: p._id, title: p.title, price: p.price }))
  );
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDB();
  });
