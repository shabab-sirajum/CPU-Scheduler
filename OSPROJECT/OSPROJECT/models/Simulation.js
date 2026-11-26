const { Schema, model } = require('mongoose');

const ALGORITHMS = ['FCFS', 'SJF', 'SRTF', 'LJF', 'LRTF', 'RR', 'PRIOR', 'PPRIOR', 'PRR', 'AGING', 'EDF', 'RM'];

const simulationSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    algorithm: { type: String, enum: ALGORITHMS, required: true },
    quantum: { type: Number, default: 2 },
    agingInterval: { type: Number, default: 3 },
    processes: [
      { _id: false, at: Number, bt: Number, pr: Number, per: Number },
    ],
    metrics: {
      avgWaiting: Number,
      avgTurnaround: Number,
      avgResponse: Number,
      cpuUtilization: Number,
      totalDuration: Number,
      throughput: Number,
      deadlinesMissed: { type: Number, default: 0 },
    },
  },
  { timestamps: true }
);
simulationSchema.index({ user: 1, createdAt: -1 });

module.exports = model('Simulation', simulationSchema);
module.exports.ALGORITHMS = ALGORITHMS;
