const express = require('express');
const resolveUser = require('../middleware/resolveUser');
const {
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
} = require('../controllers/cartController');
const { placeOrder } = require('../controllers/orderController');

const router = express.Router({ mergeParams: true });

router.use(resolveUser);

router.get('/', getCart);
router.post('/', addToCart);
router.post('/delete', removeFromCart);
router.post('/order', placeOrder);
router.patch('/:productId', updateCartItem);
router.delete('/:productId', removeFromCart);
router.delete('/', clearCart);

module.exports = router;
