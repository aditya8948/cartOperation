# NoSQL Cart & Orders API

Express + MongoDB (Mongoose) backend API demonstrating:

- **One-to-One (`User` <-> `Cart`)**: Enforced via a unique `userId` index on the `Cart` collection (`one user can have only one cart`).
- **One-to-Many (`User` <-> `Order`)**: Modeled via `userId` on the `Order` collection (`one user can have many orders; each order belongs to one user`).
- **Order Placement Flow**: Placing an order snapshots all items from the user's cart into the `orders` collection with `userId` attached and atomically empties the user's cart.
- **Order Retrieval & Logging**: `getUserOrders(userId)` fetches all previous orders for a user, logs them to the console with `console.log`, and returns structured order history ready for an orders page.

## Setup

1. Ensure MongoDB is running locally (default `mongodb://127.0.0.1:27017/cart_operations`) or set `MONGODB_URI` in `.env`.
2. Install dependencies:
   ```bash
   npm install
   ```
3. (Optional) Seed sample user, empty cart, and products:
   ```bash
   npm run seed
   ```
4. Start the server:
   ```bash
   npm start
   ```

## API Endpoints

Pass the user ID either in the URL (`/api/users/:userId/...`), via the `x-user-id` header, in `req.body.userId`, or in `req.query.userId`.

### Users & Products
- `POST /api/users` — Create user + 1-to-1 cart (`{ name, email }`)
- `GET /api/users` — List users
- `GET /api/users/:userId` — Get user with populated `cart` and `orders`
- `POST /api/products` — Create product (`{ title, price, description, imageUrl }`)
- `GET /api/products` — List products
- `GET /api/products/:productId` — Get product
- `PATCH /api/products/:productId` — Update product
- `DELETE /api/products/:productId` — Delete product

### Cart (1-to-1 with User)
- `GET /api/cart` or `GET /api/users/:userId/cart` — Get user's cart with subtotals & total
- `POST /api/cart` or `POST /api/users/:userId/cart` — Add item (`{ productId, quantity }`)
- `PATCH /api/cart/:productId` or `PATCH /api/users/:userId/cart/:productId` — Update quantity (`0` removes item)
- `DELETE /api/cart/:productId` or `DELETE /api/users/:userId/cart/:productId` — Remove item from cart
- `POST /api/cart/delete` or `POST /api/users/:userId/cart/delete` — Remove item from cart (`{ productId }`)
- `DELETE /api/cart` or `DELETE /api/users/:userId/cart` — Empty cart (or remove a single item when `productId` is passed in body/query)

### Orders (1-to-Many with User)
- `POST /api/orders`, `POST /api/users/:userId/orders`, `POST /api/cart/order`, or `POST /api/create-order` — Place order from all cart items & empty the cart
- `GET /api/orders` or `GET /api/users/:userId/orders` — Retrieve & `console.log` user's previous orders (`getUserOrders`) and return formatted order history
- `GET /api/orders/:orderId` or `GET /api/users/:userId/orders/:orderId` — Get a single order belonging to the user

## Tests

```bash
npm test
```
