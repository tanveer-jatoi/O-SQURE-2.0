const mongoose = require('mongoose');
const { TICKET_TYPES, TICKET_STATUSES } = require('../config/constants');

const ticketReplySchema = new mongoose.Schema(
  {
    byUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    at: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const ticketSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: TICKET_TYPES,
      required: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      required: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    category: {
      type: String,
      trim: true,
      default: 'general',
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      default: null,
    },
    status: {
      type: String,
      enum: TICKET_STATUSES,
      default: 'open',
    },
    studentUnread: {
      type: Boolean,
      default: false,
    },
    replies: {
      type: [ticketReplySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    collection: 'tickets',
  }
);

ticketSchema.index({ studentId: 1, createdAt: -1 });
ticketSchema.index({ status: 1, createdAt: -1 });
ticketSchema.index({ type: 1, status: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);
