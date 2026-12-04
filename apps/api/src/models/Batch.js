const mongoose = require('mongoose');
const { BATCH_STATUSES } = require('../config/constants');

const batchSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Course',
      required: true,
    },
    teacherId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Teacher',
      default: null,
    },
    days: {
      type: [String],
      default: [],
    },
    startTime: {
      type: String,
      trim: true,
      default: '',
    },
    endTime: {
      type: String,
      trim: true,
      default: '',
    },
    room: {
      type: String,
      trim: true,
      default: '',
    },
    capacity: {
      type: Number,
      default: 40,
      min: 1,
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: BATCH_STATUSES,
      default: 'active',
    },
  },
  {
    timestamps: true,
    collection: 'batches',
  }
);

batchSchema.index({ teacherId: 1 });
batchSchema.index({ courseId: 1 });

module.exports = mongoose.model('Batch', batchSchema);
