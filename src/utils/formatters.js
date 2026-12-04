const mongoose = require('mongoose');
const HttpError = require('./httpError');

/**
 * Round monetary amounts to 2 decimal places.
 * @param {number} amount
 * @returns {number}
 */
function roundCurrency(amount) {
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

/**
 * Validate a MongoDB ObjectId string and throw a 400 HttpError if invalid.
 * @param {string} id
 * @param {string} [label='ID']
 * @returns {string}
 */
function validateObjectId(id, label = 'ID') {
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    throw new HttpError(400, `Invalid ${label}`);
  }
  return id;
}

/**
 * Validate and parse a quantity value.
 * @param {*} value
 * @param {{ allowZero?: boolean, defaultValue?: number }} [options]
 * @returns {number}
 */
function parseQuantity(value, { allowZero = false, defaultValue } = {}) {
  if (value === undefined && defaultValue !== undefined) {
    return defaultValue;
  }

  const parsed = Number(value);
  const minAllowed = allowZero ? 0 : 1;

  if (!Number.isInteger(parsed) || parsed < minAllowed) {
    throw new HttpError(
      400,
      allowZero
        ? 'Quantity must be a non-negative integer'
        : 'Quantity must be a positive integer (>= 1)'
    );
  }

  return parsed;
}

module.exports = {
  roundCurrency,
  validateObjectId,
  parseQuantity,
};
