const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { sendResetMail } = require('../utils/mailer');
const { issueSession, cookieBase } = require('../utils/session');
const { isAdminEmail } = require('../utils/admins');
const v = require('../utils/validate');
const wrap = require('../utils/wrap');

const router = express.Router();

const MAX_FAILS = 5;          // wrong passwords before the account is locked
const LOCK_MS = 30 * 1000;    // lock time
const RESET_MS = 30 * 60 * 1000;
const INVALID_RESET = 'This reset link is invalid or has expired.';
// Compared against when the email does not exist, so the response time does not reveal it.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 12);

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again later.' },
});

const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');
router.post('/register', limiter, wrap(async (req, res) => {
  const name = v.str(req.body.name);
  const email = v.str(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const err = v.nameErr(name) || v.emailErr(email) || v.passwordErr(password);
  if (err) return res.status(400).json({ error: err });

  const passwordHash = await bcrypt.hash(password, 12);
  try {
    await User.create({ name, email, passwordHash, role: isAdminEmail(email) ? 'admin' : 'user' });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: 'This email is already registered. Log in instead.' });
    throw e;
  }
  res.status(201).json({ ok: true });
}));

router.post('/login', limiter, wrap(async (req, res) => {
  const email = v.str(req.body.email).toLowerCase();
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const remember = req.body.remember === true;
  if (v.emailErr(email) || !password) return res.status(400).json({ error: 'Enter your email and password.' });

  const user = await User.findOne({ email });
  if (user && user.lockUntil && user.lockUntil > Date.now()) {
    const s = Math.ceil((user.lockUntil - Date.now()) / 1000);
    return res.status(429).json({ error: `Too many failed attempts. Try again in ${s} seconds.` });
  }

  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) {
    if (user) {
      const u = await User.findByIdAndUpdate(user._id, { $inc: { failedAttempts: 1 } }, { new: true });
      if (u.failedAttempts >= MAX_FAILS) {
        await User.updateOne({ _id: user._id }, { $set: { lockUntil: new Date(Date.now() + LOCK_MS), failedAttempts: 0 } });
      }
    }
    return res.status(401).json({ error: 'Wrong email or password.' });
  }

  if (user.failedAttempts || user.lockUntil) {
    await User.updateOne({ _id: user._id }, { $set: { failedAttempts: 0, lockUntil: null } });
  }
  issueSession(res, user, remember);
  res.json({ name: user.name, email: user.email, role: user.role });
}));

router.post('/logout', (req, res) => {
  res.clearCookie('token', cookieBase());
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ name: req.user.name, email: req.user.email, role: req.user.role });
});

// Step 1 of a password reset: email a link with a one-time token.
router.post('/forgot', limiter, wrap(async (req, res) => {
  const email = v.str(req.body.email).toLowerCase();
  if (v.emailErr(email)) return res.status(400).json({ error: 'Enter a valid email address.' });

  const user = await User.findOne({ email });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.resetTokenHash = sha256(token);          // only the hash is stored
    user.resetExpires = new Date(Date.now() + RESET_MS);
    await user.save();
    const base = process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`;
    try {
      await sendResetMail(user.email, `${base}/reset.html?token=${token}`);
    } catch (e) {
      console.error('Could not send the reset email:', e.message);
    }
  }
  // Same answer whether or not the email exists.
  res.json({ message: 'If that email is registered, a password reset link has been sent. It works for 30 minutes.' });
}));

// Step 2: the link from the email brings the user here with the token.
router.post('/reset', limiter, wrap(async (req, res) => {
  const token = typeof req.body.token === 'string' ? req.body.token : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const err = v.passwordErr(password);
  if (err) return res.status(400).json({ error: err });
  if (!/^[a-f0-9]{64}$/.test(token)) return res.status(400).json({ error: INVALID_RESET });

  const user = await User.findOne({ resetTokenHash: sha256(token), resetExpires: { $gt: new Date() } });
  if (!user) return res.status(400).json({ error: INVALID_RESET });

  user.passwordHash = await bcrypt.hash(password, 12);
  user.resetTokenHash = null;
  user.resetExpires = null;
  user.failedAttempts = 0;
  user.lockUntil = null;
  user.tokenVersion += 1;                          // logs out every old session
  await user.save();
  res.json({ ok: true });
}));

module.exports = router;
