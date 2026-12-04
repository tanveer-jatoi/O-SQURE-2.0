const mongoose = require('mongoose');
const {
  ATTENDANCE_PERSON_TYPES,
  ATTENDANCE_STATUSES,
  ATTENDANCE_SOURCES,
} = require('../config/constants');

const attendanceSchema = new mongoose.Schema(
  {
    personType: {
      type: String,
      enum: ATTENDANCE_PERSON_TYPES,
      required: true,
    },
    personId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    date: {
      type: String, // YYYY-MM-DD (Asia/Karachi)
      required: true,
    },
    checkInAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ATTENDANCE_STATUSES,
      required: true,
    },
    source: {
      type: String,
      enum: ATTENDANCE_SOURCES,
      default: 'scanner',
    },
    correctedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    correctionReason: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
    collection: 'attendance',
  }
);

attendanceSchema.index({ personType: 1, personId: 1, date: 1 }, { unique: true });
attendanceSchema.index({ date: 1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
