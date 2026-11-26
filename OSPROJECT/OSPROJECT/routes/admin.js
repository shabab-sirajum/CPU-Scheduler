const express = require('express');
const mongoose = require('mongoose');
const User = require('../models/User');
const Simulation = require('../models/Simulation');
const Preset = require('../models/Preset');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const wrap = require('../utils/wrap');

const router = express.Router();
router.use(requireAuth, requireAdmin);

const DAY = 24 * 3600 * 1000;

// Totals, popular algorithms and runs per day
router.get('/overview', wrap(async (req, res) => {
  const since = new Date(Date.now() - 7 * DAY);
  const [totalUsers, totalRuns, newUsers7, runs7, popular, perDay] = await Promise.all([
    User.countDocuments(),
    Simulation.countDocuments(),
    User.countDocuments({ createdAt: { $gte: since } }),
    Simulation.countDocuments({ createdAt: { $gte: since } }),
    Simulation.aggregate([
      { $group: { _id: '$algorithm', runs: { $sum: 1 }, avgWaiting: { $avg: '$metrics.avgWaiting' } } },
      { $sort: { runs: -1, _id: 1 } },
    ]),
    Simulation.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, runs: { $sum: 1 } } },
      { $sort: { _id: 1 } },
    ]),
  ]);
  res.json({
    totalUsers, totalRuns, newUsers7, runs7,
    popular: popular.map(p => ({ algorithm: p._id, runs: p.runs, avgWaiting: p.avgWaiting })),
    perDay: perDay.map(d => ({ day: d._id, runs: d.runs })),
  });
}));

// All users with how many runs each one has (no passwords or tokens are sent)
router.get('/users', wrap(async (req, res) => {
  const users = await User.find().sort({ createdAt: -1 }).limit(200).select('name email role createdAt').lean();
  const counts = await Simulation.aggregate([{ $group: { _id: '$user', runs: { $sum: 1 }, lastRun: { $max: '$createdAt' } } }]);
  const byUser = new Map(counts.map(c => [String(c._id), c]));
  res.json({
    items: users.map(u => {
      const c = byUser.get(String(u._id));
      return {
        id: String(u._id), name: u.name, email: u.email, role: u.role, createdAt: u.createdAt,
        runs: c ? c.runs : 0, lastRun: c ? c.lastRun : null,
      };
    }),
  });
}));

// Delete a normal user and their data
router.delete('/users/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found.' });
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'You cannot delete your own account here.' });
  const target = await User.findById(req.params.id).select('role');
  if (!target) return res.status(404).json({ error: 'Not found.' });
  if (target.role === 'admin') return res.status(403).json({ error: 'Admin accounts cannot be deleted here.' });
  await Simulation.deleteMany({ user: target._id });
  await Preset.deleteMany({ user: target._id });
  await User.deleteOne({ _id: target._id });
  res.json({ ok: true });
}));

module.exports = router;
