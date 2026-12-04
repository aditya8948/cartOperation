const express = require('express');
const {
  createUser,
  getUsers,
  getUserById,
} = require('../controllers/userController');
const cartRoutes = require('./cartRoutes');
const orderRoutes = require('./orderRoutes');

const router = express.Router();

router.post('/', createUser);
router.get('/', getUsers);
router.get('/:userId', getUserById);

// Nested 1-to-1 cart and 1-to-many orders routes scoped to :userId
router.use('/:userId/cart', cartRoutes);
router.use('/:userId/orders', orderRoutes);

module.exports = router;
