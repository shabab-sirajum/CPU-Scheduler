const jwt = require('jsonwebtoken');

exports.cookieBase = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
});

// Signs a JWT and puts it in the httpOnly cookie.
// remember = false -> session cookie (gone when the browser closes)
exports.issueSession = (res, user, remember) => {
  const token = jwt.sign({ sub: user.id, v: user.tokenVersion, rem: !!remember }, process.env.JWT_SECRET, {
    expiresIn: remember ? '30d' : '1d',
  });
  const opts = exports.cookieBase();
  res.cookie('token', token, remember ? { ...opts, maxAge: 30 * 24 * 3600 * 1000 } : opts);
};
