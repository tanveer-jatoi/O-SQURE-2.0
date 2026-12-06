const mongoose = require('mongoose');
const { TEACHER_STATUSES } = require('../config/constants');

const teacherSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    employeeId: {
      type: String,
      required: true,
      trim: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    cnicEncrypted: {
      type: String,
      default: null,
      select: false,
    },
    cnicLast4: {
      type: String,
      default: null,
    },
    joiningDate: {
      type: Date,
      default: Date.now,
    },
    monthlySalary: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'monthlySalary must be a whole PKR integer.',
      },
    },
    status: {
      type: String,
      enum: TEACHER_STATUSES,
      default: 'active',
    },
  },
  {
    timestamps: true,
    collection: 'teachers',
  }
);

teacherSchema.index({ employeeId: 1 }, { unique: true });
teacherSchema.index({ userId: 1 }, { unique: true });

module.exports = mongoose.model('Teacher', teacherSchema);
