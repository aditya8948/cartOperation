const mongoose = require('mongoose');

/**
 * Central Express error handler for validation, cast, duplicate key, and HTTP errors.
 */
function errorHandler(err, _req, res, _next) {
  const statusCode = err.statusCode || err.status;
  if (statusCode && statusCode >= 400 && statusCode < 600) {
    return res.status(statusCode).json({ error: err.message });
  }

  if (err instanceof mongoose.Error.ValidationError) {
    const messages = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({ error: messages.join(', ') });
  }

  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: `Invalid ${err.path}` });
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    return res.status(409).json({ error: `Duplicate value for ${field}` });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = errorHandler;
