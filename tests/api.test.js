const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const app = require('../src/app');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Cart = require('../src/models/Cart');
const Order = require('../src/models/Order');
const { getUserOrders } = require('../src/controllers/orderController');

const TEST_MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/cart_operations_test';

let server;
let baseUrl;

async function request(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  return { status: res.status, data };
}

describe('NoSQL Cart & Orders API', () => {
  before(async () => {
    await connectDB(TEST_MONGODB_URI);
    await Promise.all([
      User.syncIndexes(),
      Cart.syncIndexes(),
      Order.syncIndexes(),
      Product.syncIndexes(),
    ]);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
    await disconnectDB();
  });

  beforeEach(async () => {
    await Promise.all([
      User.deleteMany({}),
      Product.deleteMany({}),
      Cart.deleteMany({}),
      Order.deleteMany({}),
    ]);
  });

  it('enforces a 1-to-1 User-to-Cart relationship', async () => {
    const { status, data } = await request('/api/users', {
      method: 'POST',
      body: { name: 'Alice', email: 'alice@example.com' },
    });

    assert.equal(status, 201);
    assert.equal(data.user.name, 'Alice');
    assert.equal(String(data.cart.userId), String(data.user._id));
    assert.deepEqual(data.cart.items, []);

    await assert.rejects(
      () => Cart.create({ userId: data.user._id, items: [] }),
      (err) => err.code === 11000
    );
  });

  it('adds items to cart, places order, empties cart, and logs/lists user orders (1-to-many)', async () => {
    const userRes = await request('/api/users', {
      method: 'POST',
      body: { name: 'Bob', email: 'bob@example.com' },
    });
    const userId = userRes.data.user._id;

    const p1Res = await request('/api/products', {
      method: 'POST',
      body: { title: 'Keyboard', price: 79.99, description: 'Mechanical' },
    });
    const p2Res = await request('/api/products', {
      method: 'POST',
      body: { title: 'Mouse', price: 25.5, description: 'Wireless' },
    });
    const p1Id = p1Res.data.product._id;
    const p2Id = p2Res.data.product._id;

    // Add items to cart (including incrementing quantity for p1)
    await request('/api/cart', {
      method: 'POST',
      headers: { 'x-user-id': userId },
      body: { productId: p1Id, quantity: 1 },
    });
    await request('/api/cart', {
      method: 'POST',
      headers: { 'x-user-id': userId },
      body: { productId: p1Id, quantity: 1 },
    });
    const cartAddRes = await request(`/api/users/${userId}/cart`, {
      method: 'POST',
      body: { productId: p2Id, quantity: 3 },
    });

    assert.equal(cartAddRes.status, 200);
    assert.equal(cartAddRes.data.totalItems, 5);
    assert.equal(cartAddRes.data.totalAmount, 236.48);

    // Click Order button -> moves all cart items into Orders and empties Cart
    const order1Res = await request('/api/orders', {
      method: 'POST',
      headers: { 'x-user-id': userId },
    });

    assert.equal(order1Res.status, 201);
    assert.equal(order1Res.data.cartCleared, true);
    assert.equal(order1Res.data.order.items.length, 2);
    assert.equal(order1Res.data.order.totalAmount, 236.48);
    assert.equal(String(order1Res.data.order.user._id), String(userId));

    // Cart is now empty
    const emptyCartRes = await request('/api/cart', {
      headers: { 'x-user-id': userId },
    });
    assert.equal(emptyCartRes.status, 200);
    assert.deepEqual(emptyCartRes.data.items, []);
    assert.equal(emptyCartRes.data.totalItems, 0);
    assert.equal(emptyCartRes.data.totalAmount, 0);

    // Cannot place another order while cart is empty
    const emptyOrderAttempt = await request('/api/orders', {
      method: 'POST',
      headers: { 'x-user-id': userId },
    });
    assert.equal(emptyOrderAttempt.status, 400);

    // Place a second order to verify 1-to-many User -> Orders
    await request('/api/cart', {
      method: 'POST',
      headers: { 'x-user-id': userId },
      body: { productId: p2Id, quantity: 2 },
    });
    const order2Res = await request(`/api/users/${userId}/orders`, {
      method: 'POST',
    });
    assert.equal(order2Res.status, 201);
    assert.equal(order2Res.data.order.totalAmount, 51);

    // Verify getUserOrders retrieves all orders for the user and console.logs them
    const logged = [];
    const originalLog = console.log;
    console.log = (...args) => logged.push(args.join(' '));
    try {
      const userOrders = await getUserOrders(userId);
      assert.equal(userOrders.length, 2);
      assert.ok(
        logged.some((line) => line.includes(`Orders for user ${userId}:`)),
        'Expected getUserOrders to console.log the user orders'
      );
    } finally {
      console.log = originalLog;
    }

    // Verify Orders page endpoint returns both orders with summary totals
    const originalLog2 = console.log;
    console.log = () => {};
    let ordersPageRes;
    try {
      ordersPageRes = await request('/api/orders', {
        headers: { 'x-user-id': userId },
      });
    } finally {
      console.log = originalLog2;
    }

    assert.equal(ordersPageRes.status, 200);
    assert.equal(ordersPageRes.data.orderCount, 2);
    assert.equal(ordersPageRes.data.totalSpent, 287.48);
    assert.equal(ordersPageRes.data.orders.length, 2);
    assert.equal(ordersPageRes.data.orders[0].items[0].subtotal, 51);

    // Verify GET /api/users/:userId populates both 1-to-1 cart and 1-to-many orders
    const userDetailRes = await request(`/api/users/${userId}`);
    assert.equal(userDetailRes.status, 200);
    assert.equal(userDetailRes.data.user.orders.length, 2);
    assert.deepEqual(userDetailRes.data.user.cart.items, []);
  });

  it('isolates carts and orders per user', async () => {
    const u1 = (
      await request('/api/users', {
        method: 'POST',
        body: { name: 'User One', email: 'u1@example.com' },
      })
    ).data.user;
    const u2 = (
      await request('/api/users', {
        method: 'POST',
        body: { name: 'User Two', email: 'u2@example.com' },
      })
    ).data.user;

    const product = (
      await request('/api/products', {
        method: 'POST',
        body: { title: 'USB-C Cable', price: 15 },
      })
    ).data.product;

    await request('/api/cart', {
      method: 'POST',
      headers: { 'x-user-id': u1._id },
      body: { productId: product._id, quantity: 1 },
    });

    const u1Order = await request('/api/orders', {
      method: 'POST',
      headers: { 'x-user-id': u1._id },
    });
    assert.equal(u1Order.status, 201);

    const originalLog = console.log;
    console.log = () => {};
    let u2Orders;
    try {
      u2Orders = await request('/api/orders', {
        headers: { 'x-user-id': u2._id },
      });
    } finally {
      console.log = originalLog;
    }

    assert.equal(u2Orders.status, 200);
    assert.equal(u2Orders.data.orderCount, 0);
    assert.deepEqual(u2Orders.data.orders, []);

    const crossUserOrder = await request(
      `/api/orders/${u1Order.data.order.orderId}`,
      { headers: { 'x-user-id': u2._id } }
    );
    assert.equal(crossUserOrder.status, 404);
  });

  it('supports placing orders via /api/cart/order and /api/create-order and keeps cart intact on missing products', async () => {
    const user = (
      await request('/api/users', {
        method: 'POST',
        body: { name: 'Order Tester', email: 'order-tester@example.com' },
      })
    ).data.user;

    const product = (
      await request('/api/products', {
        method: 'POST',
        body: { title: 'Monitor Stand', price: 45 },
      })
    ).data.product;

    // Order via POST /api/cart/order
    await request('/api/cart', {
      method: 'POST',
      headers: { 'x-user-id': user._id },
      body: { productId: product._id, quantity: 2 },
    });

    const cartOrderRes = await request('/api/cart/order', {
      method: 'POST',
      headers: { 'x-user-id': user._id },
    });
    assert.equal(cartOrderRes.status, 201);
    assert.equal(cartOrderRes.data.order.totalAmount, 90);
    assert.equal(cartOrderRes.data.cartCleared, true);

    // Ordering again immediately fails because the cart is now empty
    const repeatOrderRes = await request('/api/cart/order', {
      method: 'POST',
      headers: { 'x-user-id': user._id },
    });
    assert.equal(repeatOrderRes.status, 400);

    // Order via POST /api/create-order
    await request('/api/cart', {
      method: 'POST',
      headers: { 'x-user-id': user._id },
      body: { productId: product._id, quantity: 1 },
    });

    const createOrderRes = await request('/api/create-order', {
      method: 'POST',
      headers: { 'x-user-id': user._id },
    });
    assert.equal(createOrderRes.status, 201);
    assert.equal(createOrderRes.data.order.totalAmount, 45);

    const orderCount = await Order.countDocuments({ userId: user._id });
    assert.equal(orderCount, 2);

    // If a product in the cart was deleted, ordering fails and leaves the cart untouched
    const product2 = (
      await request('/api/products', {
        method: 'POST',
        body: { title: 'Temp Product', price: 10 },
      })
    ).data.product;

    await request('/api/cart', {
      method: 'POST',
      headers: { 'x-user-id': user._id },
      body: { productId: product2._id, quantity: 1 },
    });
    await Product.deleteOne({ _id: product2._id });

    const failedOrderRes = await request('/api/orders', {
      method: 'POST',
      headers: { 'x-user-id': user._id },
    });
    assert.equal(failedOrderRes.status, 400);

    const cartDoc = await Cart.findOne({ userId: user._id });
    assert.equal(cartDoc.items.length, 1);
  });

  it('supports updating and removing cart items and rejects invalid payloads', async () => {
    const user = (
      await request('/api/users', {
        method: 'POST',
        body: { name: 'Carol', email: 'carol@example.com' },
      })
    ).data.user;
    const product = (
      await request('/api/products', {
        method: 'POST',
        body: { title: 'Webcam', price: 60 },
      })
    ).data.product;

    // Missing userId
    const noUser = await request('/api/cart');
    assert.equal(noUser.status, 400);

    // Add item then update quantity
    await request('/api/cart', {
      method: 'POST',
      headers: { 'x-user-id': user._id },
      body: { productId: product._id, quantity: 1 },
    });

    const updated = await request(`/api/cart/${product._id}`, {
      method: 'PATCH',
      headers: { 'x-user-id': user._id },
      body: { quantity: 4 },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.data.totalItems, 4);
    assert.equal(updated.data.totalAmount, 240);

    // Quantity 0 removes item
    const removedViaPatch = await request(`/api/cart/${product._id}`, {
      method: 'PATCH',
      headers: { 'x-user-id': user._id },
      body: { quantity: 0 },
    });
    assert.equal(removedViaPatch.status, 200);
    assert.equal(removedViaPatch.data.items.length, 0);
  });

  it('deletes items from cart via DELETE, body productId, and POST /delete without dropping other items', async () => {
    const user = (
      await request('/api/users', {
        method: 'POST',
        body: { name: 'Dana', email: 'dana@example.com' },
      })
    ).data.user;

    const [p1, p2, p3, p4] = await Promise.all([
      request('/api/products', { method: 'POST', body: { title: 'Item 1', price: 10 } }),
      request('/api/products', { method: 'POST', body: { title: 'Item 2', price: 20 } }),
      request('/api/products', { method: 'POST', body: { title: 'Item 3', price: 30 } }),
      request('/api/products', { method: 'POST', body: { title: 'Item 4', price: 40 } }),
    ]).then((responses) => responses.map((r) => r.data.product));

    for (const p of [p1, p2, p3, p4]) {
      await request('/api/cart', {
        method: 'POST',
        headers: { 'x-user-id': user._id },
        body: { productId: p._id, quantity: 1 },
      });
    }

    // 1) Delete via DELETE /api/cart/:productId
    const del1 = await request(`/api/cart/${p1._id}`, {
      method: 'DELETE',
      headers: { 'x-user-id': user._id },
    });
    assert.equal(del1.status, 200);
    assert.equal(del1.data.message, 'Item removed from cart');
    assert.equal(del1.data.totalItems, 3);
    assert.equal(del1.data.totalAmount, 90);

    // 2) Delete via nested DELETE /api/users/:userId/cart/:productId
    const del2 = await request(`/api/users/${user._id}/cart/${p2._id}`, {
      method: 'DELETE',
    });
    assert.equal(del2.status, 200);
    assert.equal(del2.data.totalItems, 2);
    assert.equal(del2.data.totalAmount, 70);

    // 3) Delete via POST /api/cart/delete with { productId }
    const del3 = await request('/api/cart/delete', {
      method: 'POST',
      headers: { 'x-user-id': user._id },
      body: { productId: p3._id },
    });
    assert.equal(del3.status, 200);
    assert.equal(del3.data.totalItems, 1);
    assert.equal(del3.data.totalAmount, 40);

    // 4) Empty productId on DELETE /api/cart returns 400 and does NOT clear remaining item
    const badClear = await request('/api/cart', {
      method: 'DELETE',
      headers: { 'x-user-id': user._id },
      body: { productId: '' },
    });
    assert.equal(badClear.status, 400);

    // 5) DELETE /api/cart with { productId } deletes only that item
    const del4 = await request('/api/cart', {
      method: 'DELETE',
      headers: { 'x-user-id': user._id },
      body: { productId: p4._id },
    });
    assert.equal(del4.status, 200);
    assert.deepEqual(del4.data.items, []);
    assert.equal(del4.data.totalAmount, 0);

    // 6) Deleting missing item returns 404; invalid productId returns 400
    const missingItem = await request(`/api/cart/${p1._id}`, {
      method: 'DELETE',
      headers: { 'x-user-id': user._id },
    });
    assert.equal(missingItem.status, 404);

    const invalidItem = await request('/api/cart/not-an-id', {
      method: 'DELETE',
      headers: { 'x-user-id': user._id },
    });
    assert.equal(invalidItem.status, 400);

    // 7) Concurrent deletes of two different products leave the third intact
    for (const p of [p1, p2, p3]) {
      await request('/api/cart', {
        method: 'POST',
        headers: { 'x-user-id': user._id },
        body: { productId: p._id, quantity: 1 },
      });
    }

    const [c1, c2] = await Promise.all([
      request(`/api/cart/${p1._id}`, {
        method: 'DELETE',
        headers: { 'x-user-id': user._id },
      }),
      request(`/api/cart/${p2._id}`, {
        method: 'DELETE',
        headers: { 'x-user-id': user._id },
      }),
    ]);
    assert.equal(c1.status, 200);
    assert.equal(c2.status, 200);

    const afterConcurrent = await request('/api/cart', {
      headers: { 'x-user-id': user._id },
    });
    assert.equal(afterConcurrent.data.items.length, 1);
    assert.equal(String(afterConcurrent.data.items[0].productId), String(p3._id));

    // 8) DELETE /api/cart without productId clears all remaining items
    const cleared = await request('/api/cart', {
      method: 'DELETE',
      headers: { 'x-user-id': user._id },
    });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.data.message, 'Cart cleared');
    assert.deepEqual(cleared.data.items, []);
  });
});
