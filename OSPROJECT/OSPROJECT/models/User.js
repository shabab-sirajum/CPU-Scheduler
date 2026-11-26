const { Schema, model } = require('mongoose');

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    failedAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    resetTokenHash: { type: String, default: null, index: true },
    resetExpires: { type: Date, default: null },
    // Increase to log the user out everywhere (done after a password reset).
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = model('User', userSchema);
