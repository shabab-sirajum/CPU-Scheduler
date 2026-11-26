const express = require('express');
const rateLimit = require('express-rate-limit');
const Engine = require('../public/engine.js');   // same scheduling code the browser can use
const Simulation = require('../models/Simulation');
const { requireAuth } = require('../middleware/auth');
const wrap = require('../utils/wrap');

const router = express.Router();
const MAX_PER_USER = 200;   // oldest saved runs are removed after this

router.use(requireAuth);
router.use(rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => String(req.user._id),
  message: { error: 'Too many simulations. Wait a minute.' },
}));

// POST /api/simulate
// body: { algorithm, quantum, agingInterval, processes:[{at,bt,pr,per}], save }
// The server runs the scheduling algorithm and sends back the Gantt segments and metrics.
router.post('/', wrap(async (req, res) => {
  const result = Engine.run(req.body);
  if (result.error) return res.status(400).json({ error: result.error });

  let id = null;
  if (req.body.save === true) {
    // metrics come from the server's own calculation, never from the browser
    const doc = await Simulation.create({
      user: req.user._id,
      algorithm: result.algorithm,
      quantum: result.quantum,
      agingInterval: result.agingInterval,
      processes: result.tasks.map(p => ({ at: p.at, bt: p.bt, pr: p.pr, per: p.per })),
      metrics: result.metrics,
    });
    id = doc.id;
    const old = await Simulation.find({ user: req.user._id }).sort({ createdAt: -1 }).skip(MAX_PER_USER).select('_id').lean();
    if (old.length) await Simulation.deleteMany({ _id: { $in: old.map(o => o._id) } });
  }
  res.json({ ...result, saved: id !== null, id });
}));

module.exports = router;
