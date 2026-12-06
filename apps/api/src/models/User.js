const mongoose = require('mongoose');
const { ROLES, PERMISSION_SECTIONS, USER_STATUSES } = require('../config/constants');

const userSchema = new mongoose.Schema(
  {
    fullName: {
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
    loginId: {
      type: String,
      trim: true,
      default: undefined,
    },
    phone: {
      type: String,
      trim: true,
      default: undefined,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      required: true,
    },
    permissions: {
      type: [String],
      default: [],
      validate: {
        validator(values) {
          return values.every((v) => v === '*' || PERMISSION_SECTIONS.includes(v));
        },
        message: 'Invalid permission key.',
      },
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      default: 'active',
    },
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    failedLoginCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    lockUntil: {
      type: Date,
      default: null,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

userSchema.index({ email: 1 }, { unique: true, sparse: true });
userSchema.index(
  { loginId: 1 },
  { unique: true, sparse: true, collation: { locale: 'en', strength: 2 } }
);
userSchema.index({ phone: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('User', userSchema);
