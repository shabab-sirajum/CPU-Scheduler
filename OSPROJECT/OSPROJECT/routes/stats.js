const express = require('express');
const mongoose = require('mongoose');
const Simulation = require('../models/Simulation');
const { requireAuth } = require('../middleware/auth');
const wrap = require('../utils/wrap');

const router = express.Router();
router.use(requireAuth);

// GET /api/stats : my runs grouped by algorithm (MongoDB aggregation)
router.get('/', wrap(async (req, res) => {
  // aggregate() does not cast ids for us, so build the ObjectId by hand
  const uid = new mongoose.Types.ObjectId(req.user.id);
  const rows = await Simulation.aggregate([
    { $match: { user: uid } },
    { $group: {
        _id: '$algorithm',
        runs: { $sum: 1 },
        avgWaiting: { $avg: '$metrics.avgWaiting' },
        avgTurnaround: { $avg: '$metrics.avgTurnaround' },
        avgResponse: { $avg: '$metrics.avgResponse' },
        avgCpuUtilization: { $avg: '$metrics.cpuUtilization' },
        deadlinesMissed: { $sum: '$metrics.deadlinesMissed' },
        lastRun: { $max: '$createdAt' },
    } },
    { $sort: { runs: -1, _id: 1 } },
  ]);

  const byAlgorithm = rows.map(r => ({
    algorithm: r._id,
    runs: r.runs,
    avgWaiting: r.avgWaiting,
    avgTurnaround: r.avgTurnaround,
    avgResponse: r.avgResponse,
    avgCpuUtilization: r.avgCpuUtilization,
    deadlinesMissed: r.deadlinesMissed,
    lastRun: r.lastRun,
  }));
  const lowest = byAlgorithm.reduce((best, a) => (!best || a.avgWaiting < best.avgWaiting ? a : best), null);
  res.json({
    totalRuns: byAlgorithm.reduce((s, a) => s + a.runs, 0),
    mostUsed: byAlgorithm.length ? byAlgorithm[0].algorithm : null,
    lowestAvgWaiting: lowest ? lowest.algorithm : null,
    byAlgorithm,
  });
}));

module.exports = router;
