const express = require('express');
const { z } = require('zod');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const { AuditLog } = require('../models');

const router = express.Router();

const listAuditQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    actorId: z.string().trim().optional(),
    action: z.string().trim().optional(),
    entityType: z.string().trim().optional(),
  })
  .strict();

router.get(
  '/',
  auth,
  requireRole('admin'),
  requirePermission('audit'),
  validate(listAuditQuerySchema, 'query'),
  async (req, res, next) => {
    try {
      const { page, limit, actorId, action, entityType } = req.query;
      const filter = {};
      if (actorId) filter.actorId = actorId;
      if (action) filter.action = action;
      if (entityType) filter.entityType = entityType;

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        AuditLog.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .populate('actorId', 'fullName email role')
          .lean(),
        AuditLog.countDocuments(filter),
      ]);

      return res.status(200).json({
        items,
        meta: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
