const Product = require('../models/Product');
const Cart = require('../models/Cart');
const HttpError = require('../utils/httpError');
const { validateObjectId } = require('../utils/formatters');

/**
 * Create a new product.
 */
async function createProduct(req, res) {
  const { title, price, description, imageUrl, userId } = req.body || {};
  if (userId !== undefined && userId !== null) {
    validateObjectId(userId, 'userId');
  }

  const product = await Product.create({
    title,
    price,
    description,
    imageUrl,
    userId,
  });

  return res.status(201).json({ product });
}

/**
 * Get all products.
 */
async function getProducts(_req, res) {
  const products = await Product.find().sort({ createdAt: -1 });
  return res.json({ products });
}

/**
 * Get a single product by ID.
 */
async function getProductById(req, res) {
  const { productId } = req.params;
  validateObjectId(productId, 'productId');

  const product = await Product.findById(productId);
  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  return res.json({ product });
}

/**
 * Update an existing product.
 */
async function updateProduct(req, res) {
  const { productId } = req.params;
  validateObjectId(productId, 'productId');

  const allowedFields = ['title', 'price', 'description', 'imageUrl'];
  const updates = {};
  for (const field of allowedFields) {
    if (req.body?.[field] !== undefined) {
      updates[field] = req.body[field];
    }
  }

  const product = await Product.findByIdAndUpdate(productId, updates, {
    returnDocument: 'after',
    runValidators: true,
  });

  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  return res.json({ product });
}

/**
 * Delete a product and remove any dangling references from carts.
 */
async function deleteProduct(req, res) {
  const { productId } = req.params;
  validateObjectId(productId, 'productId');

  const product = await Product.findByIdAndDelete(productId);
  if (!product) {
    throw new HttpError(404, 'Product not found');
  }

  await Cart.updateMany({}, { $pull: { items: { productId: product._id } } });

  return res.json({ message: 'Product deleted', productId: product._id });
}

module.exports = {
  createProduct,
  getProducts,
  getProductById,
  updateProduct,
  deleteProduct,
};
