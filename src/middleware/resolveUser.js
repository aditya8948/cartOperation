const User = require('../models/User');
const HttpError = require('../utils/httpError');
const { validateObjectId } = require('../utils/formatters');

/**
 * Resolve the target user from params, header, body, or query and attach req.user.
 * Supports both /users/:userId/... routes and top-level /cart, /orders routes.
 */
async function resolveUser(req, _res, next) {
  try {
    const userId =
      req.params.userId ||
      req.headers['x-user-id'] ||
      req.body?.userId ||
      req.query?.userId;

    if (!userId) {
      throw new HttpError(
        400,
        'userId is required (pass via route param, x-user-id header, body, or query)'
      );
    }

    validateObjectId(userId, 'userId');

    const user = await User.findById(userId);
    if (!user) {
      throw new HttpError(404, 'User not found');
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = resolveUser;
