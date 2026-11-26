const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const Simulation = require('../models/Simulation');
const Preset = require('../models/Preset');
const { requireAuth } = require('../middleware/auth');
const { issueSession, cookieBase } = require('../utils/session');
const v = require('../utils/validate');
const wrap = require('../utils/wrap');

const router = express.Router();
router.use(requireAuth);

// Password checks are limited per user, so a stolen session cannot guess the password forever.
const sensitive = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => String(req.user._id),
  message: { error: 'Too many attempts. Try again later.' },
});

const str = x => (typeof x === 'string' ? x : '');
// 403 (not 401) on purpose: the browser treats 401 as "session expired" and logs out.
const WRONG = { error: 'Your current password is wrong.' };

// Change my name
router.patch('/profile', wrap(async (req, res) => {
  const name = v.str(req.body.name);
  const err = v.nameErr(name);
  if (err) return res.status(400).json({ error: err });
  await User.updateOne({ _id: req.user._id }, { $set: { name } });
  res.json({ name, email: req.user.email, role: req.user.role });
}));

// Change my password
router.post('/password', sensitive, wrap(async (req, res) => {
  const current = str(req.body.currentPassword);
  const next = str(req.body.newPassword);
  const err = v.passwordErr(next);
  if (err) return res.status(400).json({ error: err });

  const user = await User.findById(req.user._id);
  if (!current || !(await bcrypt.compare(current, user.passwordHash))) return res.status(403).json(WRONG);
  if (current === next) return res.status(400).json({ error: 'The new password must be different.' });

  user.passwordHash = await bcrypt.hash(next, 12);
  user.tokenVersion += 1;            // every other device is logged out
  user.failedAttempts = 0;
  user.lockUntil = null;
  await user.save();
  issueSession(res, user, req.remember);   // this browser stays logged in
  res.json({ ok: true });
}));

// Delete my account and everything saved under it
router.delete('/', sensitive, wrap(async (req, res) => {
  const user = await User.findById(req.user._id);
  if (!(await bcrypt.compare(str(req.body.password), user.passwordHash))) return res.status(403).json(WRONG);
  await Simulation.deleteMany({ user: user._id });
  await Preset.deleteMany({ user: user._id });
  await User.deleteOne({ _id: user._id });
  res.clearCookie('token', cookieBase());
  res.json({ ok: true });
}));

module.exports = router;
