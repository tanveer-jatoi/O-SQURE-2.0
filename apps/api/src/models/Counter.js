const mongoose = require('mongoose');

const counterSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      trim: true,
    },
    value: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
    collection: 'counters',
  }
);

counterSchema.index({ key: 1 }, { unique: true });

module.exports = mongoose.model('Counter', counterSchema);
