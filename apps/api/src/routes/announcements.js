const express = require('express');
const { z } = require('zod');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { ANNOUNCEMENT_AUDIENCES, ANNOUNCEMENT_STATUSES } = require('../config/constants');
const { Announcement } = require('../models');

const router = express.Router();

const createAnnouncementSchema = z
  .object({
    title: z.string().trim().min(2, 'Title is required'),
    message: z.string().trim().min(2, 'Message is required'),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES).default('all'),
    batchIds: z.array(z.string().trim()).default([]),
    category: z.string().trim().default('general'),
    priority: z.enum(['normal', 'high', 'urgent']).default('normal'),
    status: z.enum(ANNOUNCEMENT_STATUSES).default('published'),
  })
  .strict();

const updateAnnouncementSchema = z
  .object({
    title: z.string().trim().min(2).optional(),
    message: z.string().trim().min(2).optional(),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES).optional(),
    batchIds: z.array(z.string().trim()).optional(),
    category: z.string().trim().optional(),
    priority: z.enum(['normal', 'high', 'urgent']).optional(),
    status: z.enum(ANNOUNCEMENT_STATUSES).optional(),
  })
  .strict();

router.use(auth);

router.get(
  '/',
  requireRole('admin', 'teacher'),
  requirePermission('announcements'),
  async (req, res, next) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const filter = {};
      if (req.query.status) filter.status = req.query.status;
      if (req.query.audience) filter.audience = req.query.audience;

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        Announcement.find(filter)
          .populate('createdBy', 'fullName')
          .populate('batchIds', 'name')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Announcement.countDocuments(filter),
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

router.post(
  '/',
  requireRole('admin'),
  requirePermission('announcements'),
  validate(createAnnouncementSchema),
  async (req, res, next) => {
    try {
      const announcement = await Announcement.create({
        ...req.body,
        createdBy: req.user._id,
      });

      await req.audit({
        action: 'ANNOUNCEMENT_CREATED',
        entityType: 'Announcement',
        entityId: announcement._id,
        after: { title: announcement.title, audience: announcement.audience },
      });

      return res.status(201).json({ announcement });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/:id',
  requireRole('admin'),
  requirePermission('announcements'),
  validate(updateAnnouncementSchema),
  async (req, res, next) => {
    try {
      const announcement = await Announcement.findById(req.params.id);
      if (!announcement) {
        return next(new AppError('Announcement not found', 404, 'NOT_FOUND'));
      }

      const before = { title: announcement.title, status: announcement.status };
      Object.assign(announcement, req.body);
      await announcement.save();

      await req.audit({
        action: 'ANNOUNCEMENT_UPDATED',
        entityType: 'Announcement',
        entityId: announcement._id,
        before,
        after: { title: announcement.title, status: announcement.status },
      });

      return res.status(200).json({ announcement });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
