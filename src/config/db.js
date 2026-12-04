const mongoose = require('mongoose');

/**
 * Connect to MongoDB using the provided URI or MONGODB_URI env variable.
 * @param {string} [uri]
 * @returns {Promise<typeof mongoose>}
 */
async function connectDB(uri) {
  const mongoUri =
    uri || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cart_operations';

  await mongoose.connect(mongoUri);
  return mongoose;
}

/**
 * Close the active Mongoose connection cleanly.
 * @returns {Promise<void>}
 */
async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = {
  connectDB,
  disconnectDB,
};
