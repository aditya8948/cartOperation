const express = require('express');
const resolveUser = require('../middleware/resolveUser');
const {
  placeOrder,
  getOrders,
  getOrderById,
} = require('../controllers/orderController');

const router = express.Router({ mergeParams: true });

router.use(resolveUser);

router.post('/', placeOrder);
router.get('/', getOrders);
router.get('/:orderId', getOrderById);

module.exports = router;
