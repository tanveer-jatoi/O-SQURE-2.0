const mongoose = require('mongoose');
const { STUDENT_STATUSES, DISCOUNT_TYPES } = require('../config/constants');

const studentSchema = new mongoose.Schema(
  {
    rollNo: {
      type: String,
      required: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    parentName: {
      type: String,
      required: true,
      trim: true,
    },
    parentPhone: {
      type: String,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: undefined,
    },
    dob: {
      type: Date,
      default: null,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other'],
      default: 'male',
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    status: {
      type: String,
      enum: STUDENT_STATUSES,
      default: 'active',
    },
    discount: {
      type: {
        type: String,
        enum: DISCOUNT_TYPES,
        default: 'none',
      },
      value: {
        type: Number,
        default: 0,
        min: 0,
      },
      reason: {
        type: String,
        trim: true,
        default: '',
      },
    },
    joinedAt: {
      type: Date,
      default: Date.now,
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
    openingBalance: {
      type: Number,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'openingBalance must be a whole PKR integer.',
      },
    },
    feeStartMonth: {
      type: String,
      trim: true,
      default: '',
    },
    importedFromOld: {
      type: Boolean,
      default: false,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: undefined,
    },
  },
  {
    timestamps: true,
    collection: 'students',
  }
);

studentSchema.index(
  { rollNo: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } }
);
studentSchema.index({ fullName: 'text', phone: 'text' });

module.exports = mongoose.model('Student', studentSchema);
