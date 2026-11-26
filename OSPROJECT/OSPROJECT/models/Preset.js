const { Schema, model } = require('mongoose');

const ALGORITHMS = ['FCFS', 'SJF', 'SRTF', 'LJF', 'LRTF', 'RR', 'PRIOR', 'PPRIOR', 'PRR', 'AGING', 'EDF', 'RM'];

// A named process table the user wants to reuse.
const presetSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    algorithm: { type: String, enum: ALGORITHMS, required: true },
    quantum: { type: Number, default: 2 },
    agingInterval: { type: Number, default: 3 },
    processes: [{ _id: false, at: Number, bt: Number, pr: Number, per: Number }],
  },
  { timestamps: true }
);
presetSchema.index({ user: 1, name: 1 }, { unique: true });

module.exports = model('Preset', presetSchema);
