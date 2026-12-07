const express = require('express');
const mongoose = require('mongoose');
const { z } = require('zod');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const AppError = require('../utils/appError');
const { TICKET_TYPES, TICKET_STATUSES } = require('../config/constants');
const { Ticket, Student } = require('../models');

const router = express.Router();

const listTicketsQuerySchema = z
  .object({
    type: z.enum(TICKET_TYPES).optional(),
    status: z.enum(TICKET_STATUSES).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const replySchema = z
  .object({
    message: z.string().trim().min(1, 'Reply message is required').max(1000),
  })
  .strict();

const updateTicketSchema = z
  .object({
    status: z.enum(TICKET_STATUSES),
  })
  .strict();

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.use(auth, requireRole('admin'), requirePermission('tickets'));

router.get('/', validate(listTicketsQuerySchema, 'query'), async (req, res, next) => {
  try {
    const { type, status, search, page, limit } = req.query;
    const filter = {};
    if (type) filter.type = type;
    if (status) filter.status = status;

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      const matchedStudents = await Student.find({
        $or: [{ fullName: regex }, { rollNo: regex }],
      })
        .select('_id')
        .lean();
      const studentIds = matchedStudents.map((s) => s._id);
      filter.$or = [{ subject: regex }];
      if (studentIds.length > 0) {
        filter.$or.push({ studentId: mongoose.trusted({ $in: studentIds }) });
      }
    }

    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      Ticket.find(filter)
        .populate('studentId', 'rollNo fullName phone')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Ticket.countDocuments(filter),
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
});

router.get('/:id', async (req, res, next) => {
  try {
    const ticket = await Ticket.findById(req.params.id)
      .populate('studentId', 'rollNo fullName phone')
      .populate('replies.byUserId', 'fullName role')
      .lean();
    if (!ticket) {
      return next(new AppError('Ticket not found', 404, 'NOT_FOUND'));
    }
    return res.status(200).json({ ticket });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/replies', validate(replySchema), async (req, res, next) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      return next(new AppError('Ticket not found', 404, 'NOT_FOUND'));
    }

    ticket.replies.push({
      byUserId: req.user._id,
      role: req.user.role,
      message: req.body.message,
      at: new Date(),
    });
    ticket.studentUnread = true;
    await ticket.save();

    await req.audit({
      action: 'TICKET_REPLIED',
      entityType: 'Ticket',
      entityId: ticket._id,
      after: { status: ticket.status, replyCount: ticket.replies.length },
    });

    const populated = await Ticket.findById(ticket._id)
      .populate('studentId', 'rollNo fullName phone')
      .populate('replies.byUserId', 'fullName role')
      .lean();

    return res.status(201).json({ ticket: populated });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', validate(updateTicketSchema), async (req, res, next) => {
  try {
    const ticket = await Ticket.findById(req.params.id);
    if (!ticket) {
      return next(new AppError('Ticket not found', 404, 'NOT_FOUND'));
    }

    const before = { status: ticket.status };
    ticket.status = req.body.status;
    await ticket.save();

    await req.audit({
      action: 'TICKET_STATUS_UPDATED',
      entityType: 'Ticket',
      entityId: ticket._id,
      before,
      after: { status: ticket.status },
    });

    return res.status(200).json({ ticket });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
