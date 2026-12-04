const mongoose = require('mongoose');
const { ANNOUNCEMENT_AUDIENCES, ANNOUNCEMENT_STATUSES } = require('../config/constants');

const announcementSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
    },
    audience: {
      type: String,
      enum: ANNOUNCEMENT_AUDIENCES,
      default: 'all',
    },
    batchIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'Batch',
      default: [],
    },
    category: {
      type: String,
      trim: true,
      default: 'general',
    },
    priority: {
      type: String,
      enum: ['normal', 'high', 'urgent'],
      default: 'normal',
    },
    status: {
      type: String,
      enum: ANNOUNCEMENT_STATUSES,
      default: 'published',
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    collection: 'announcements',
  }
);

announcementSchema.index({ status: 1 });

module.exports = mongoose.model('Announcement', announcementSchema);
