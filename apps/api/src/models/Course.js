const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
      default: '',
    },
    durationMonths: {
      type: Number,
      min: 1,
      default: null,
      validate: {
        validator: (v) => v === null || v === undefined || Number.isInteger(v),
        message: 'durationMonths must be a whole integer.',
      },
    },
    monthlyFee: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'monthlyFee must be a whole PKR integer.',
      },
    },
    registrationFee: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'registrationFee must be a whole PKR integer.',
      },
    },
    schedule: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    collection: 'courses',
  }
);

courseSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

module.exports = mongoose.model('Course', courseSchema);
