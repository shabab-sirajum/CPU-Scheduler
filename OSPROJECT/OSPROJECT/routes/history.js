const express = require('express');
const mongoose = require('mongoose');
const Simulation = require('../models/Simulation');
const { requireAuth } = require('../middleware/auth');
const { toCsv } = require('../utils/csv');
const wrap = require('../utils/wrap');

// Runs are saved by POST /api/simulate (save: true). This file lists, exports and deletes them.
const router = express.Router();
router.use(requireAuth);

const r2 = x => (typeof x === 'number' ? Math.round(x * 100) / 100 : '');

// Download my runs as a CSV file (opens in Excel)
router.get('/export', wrap(async (req, res) => {
  const docs = await Simulation.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(1000).lean();
  const header = ['date', 'algorithm', 'quantum', 'aging_interval', 'process_count', 'processes (AT/BT/priority/period)',
    'avg_waiting', 'avg_turnaround', 'avg_response', 'cpu_utilization_percent', 'total_duration', 'throughput', 'deadlines_missed'];
  const rows = docs.map(d => [
    new Date(d.createdAt).toISOString(), d.algorithm, d.quantum, d.agingInterval, d.processes.length,
    d.processes.map((p, i) => `P${i + 1}(${p.at}/${p.bt}/${p.pr}/${p.per})`).join(' '),
    r2(d.metrics.avgWaiting), r2(d.metrics.avgTurnaround), r2(d.metrics.avgResponse),
    r2(d.metrics.cpuUtilization), d.metrics.totalDuration, Math.round(d.metrics.throughput * 1000) / 1000,
    d.metrics.deadlinesMissed || 0,
  ]);
  res.set({
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="cpu-scheduler-history.csv"',
  });
  res.send(toCsv(header, rows));
}));

// List my runs, newest first
router.get('/', wrap(async (req, res) => {
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
  const docs = await Simulation.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(limit).lean();
  res.json({
    items: docs.map(d => ({
      id: String(d._id),
      algorithm: d.algorithm,
      quantum: d.quantum,
      agingInterval: d.agingInterval,
      processes: d.processes,
      metrics: d.metrics,
      createdAt: d.createdAt,
    })),
  });
}));

// Delete all my runs
router.delete('/', wrap(async (req, res) => {
  const r = await Simulation.deleteMany({ user: req.user._id });
  res.json({ deleted: r.deletedCount });
}));

// Delete one of my runs
router.delete('/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found.' });
  const r = await Simulation.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) return res.status(404).json({ error: 'Not found.' });
  res.json({ ok: true });
}));

module.exports = router;
