const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_ERRORS = ['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'];

exports.requireAuth = async (req, res, next) => {
  try {
    const token = req.cookies && req.cookies.token;
    if (!token) return res.status(401).json({ error: 'Not logged in.' });
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(payload.sub).select('name email role tokenVersion');
    if (!user || user.tokenVersion !== payload.v) {
      return res.status(401).json({ error: 'Session expired. Log in again.' });
    }
    req.user = user;
    req.remember = payload.rem === true;
    next();
  } catch (e) {
    if (JWT_ERRORS.includes(e.name)) return res.status(401).json({ error: 'Session expired. Log in again.' });
    next(e);
  }
};

// use after requireAuth
exports.requireAdmin = (req, res, next) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admins only.' });
  next();
};
