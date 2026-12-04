const mongoose = require('mongoose');
const { LATE_FINE_TYPES } = require('../config/constants');

const settingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'default',
      immutable: true,
    },
    dueDay: {
      type: Number,
      default: 10,
      min: 1,
      max: 28,
    },
    lateFine: {
      type: {
        type: String,
        enum: LATE_FINE_TYPES,
        default: 'flat',
      },
      amount: {
        type: Number,
        default: 0,
        min: 0,
        validate: {
          validator: Number.isInteger,
          message: 'lateFine.amount must be a whole PKR integer.',
        },
      },
    },
    officialCheckIn: {
      type: String,
      default: '09:00',
    },
    graceMinutes: {
      type: Number,
      default: 10,
      min: 0,
    },
    offDays: {
      type: [String],
      default: ['Sun'],
    },
    rollNoPrefix: {
      type: String,
      default: 'OSQ-',
      trim: true,
    },
    nextRollNo: {
      type: Number,
      default: 1,
      min: 1,
    },
    absentCutoff: {
      type: String,
      default: '23:00',
    },
  },
  {
    timestamps: true,
    collection: 'settings',
  }
);

settingSchema.index({ key: 1 }, { unique: true });

module.exports = mongoose.model('Setting', settingSchema);
