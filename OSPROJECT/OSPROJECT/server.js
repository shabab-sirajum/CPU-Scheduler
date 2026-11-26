require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cookieParser = require('cookie-parser');
const User = require('./models/User');
const { adminEmails } = require('./utils/admins');

const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cpuscheduler';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is missing or too short. Set a long random value in the .env file (see .env.example).');
  process.exit(1);
}

const app = express();
app.disable('x-powered-by');
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'same-origin',
  });
  next();
});
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// API
app.use('/api/auth', require('./routes/auth'));
app.use('/api/simulate', require('./routes/simulate'));
app.use('/api/history', require('./routes/history'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api/presets', require('./routes/presets'));
app.use('/api/account', require('./routes/account'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// Frontend (only the public/ folder is served, so server code and .env stay private)
app.get('/', (req, res) => res.redirect('/login.html'));
app.use(express.static(path.join(__dirname, 'public')));

// Errors
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

mongoose
  .connect(MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');
    // accounts listed in ADMIN_EMAILS become admins
    const admins = adminEmails();
    if (admins.length) await User.updateMany({ email: { $in: admins } }, { $set: { role: 'admin' } });
    app.listen(PORT, () => console.log(`Open http://localhost:${PORT}`));
  })
  .catch(err => {
    console.error('Could not connect to MongoDB:', err.message);
    process.exit(1);
  });
