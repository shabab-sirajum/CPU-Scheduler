const express = require('express');
const mongoose = require('mongoose');
const Engine = require('../public/engine.js');
const Preset = require('../models/Preset');
const { requireAuth } = require('../middleware/auth');
const v = require('../utils/validate');
const wrap = require('../utils/wrap');

const router = express.Router();
const MAX_PRESETS = 30;
router.use(requireAuth);

// Checks the body and returns { data } or { error }
function parse(body) {
  const b = body || {};
  const name = v.str(b.name);
  if (name.length < 1 || name.length > 40) return { error: 'Give the set a name (1-40 characters).' };
  const err = Engine.validate(b);   // same rules as the simulator
  if (err) return { error: err };
  return {
    data: {
      name,
      algorithm: b.algorithm,
      quantum: b.quantum === undefined ? 2 : b.quantum,
      agingInterval: b.agingInterval === undefined ? 3 : b.agingInterval,
      processes: b.processes.map(p => ({ at: p.at, bt: p.bt, pr: p.pr, per: p.per })),
    },
  };
}
const view = d => ({
  id: String(d._id), name: d.name, algorithm: d.algorithm, quantum: d.quantum,
  agingInterval: d.agingInterval, processes: d.processes,
});
const DUPLICATE = 'A set with this name already exists.';

router.get('/', wrap(async (req, res) => {
  const docs = await Preset.find({ user: req.user._id }).sort({ name: 1 }).limit(MAX_PRESETS).lean();
  res.json({ items: docs.map(view) });
}));

router.post('/', wrap(async (req, res) => {
  const p = parse(req.body);
  if (p.error) return res.status(400).json({ error: p.error });
  if ((await Preset.countDocuments({ user: req.user._id })) >= MAX_PRESETS) {
    return res.status(400).json({ error: `You can keep at most ${MAX_PRESETS} saved sets. Delete one first.` });
  }
  try {
    const doc = await Preset.create({ user: req.user._id, ...p.data });
    res.status(201).json(view(doc));
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: DUPLICATE });
    throw e;
  }
}));

router.put('/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found.' });
  const p = parse(req.body);
  if (p.error) return res.status(400).json({ error: p.error });
  try {
    const doc = await Preset.findOneAndUpdate({ _id: req.params.id, user: req.user._id }, { $set: p.data }, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: 'Not found.' });
    res.json(view(doc));
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ error: DUPLICATE });
    throw e;
  }
}));

router.delete('/:id', wrap(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Not found.' });
  const r = await Preset.deleteOne({ _id: req.params.id, user: req.user._id });
  if (!r.deletedCount) return res.status(404).json({ error: 'Not found.' });
  res.json({ ok: true });
}));

module.exports = router;
