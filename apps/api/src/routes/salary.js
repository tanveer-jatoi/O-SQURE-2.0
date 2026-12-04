const express = require('express');
const { z } = require('zod');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const { PAYMENT_METHODS } = require('../config/constants');
const { getKarachiDateString } = require('../utils/dates');
const { listMonthlySalaries, markSalaryPaid } = require('../services/salary');

const router = express.Router();

const salaryQuerySchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/, 'month must be YYYY-MM')
      .optional(),
  })
  .strict();

const paySalarySchema = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-\d{2}$/, 'month must be YYYY-MM')
      .optional(),
    method: z.enum(PAYMENT_METHODS).default('cash'),
  })
  .strict();

router.use(auth, requireRole('admin'), requirePermission('salary'));

router.get('/', validate(salaryQuerySchema, 'query'), async (req, res, next) => {
  try {
    const result = await listMonthlySalaries(req.query.month);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
});

router.post('/:teacherId/pay', validate(paySalarySchema), async (req, res, next) => {
  try {
    const month = req.body.month || getKarachiDateString().slice(0, 7);
    const salaryPayment = await markSalaryPaid({
      teacherId: req.params.teacherId,
      month,
      method: req.body.method,
    });

    await req.audit({
      action: 'SALARY_PAID',
      entityType: 'SalaryPayment',
      entityId: salaryPayment._id,
      after: {
        teacherId: salaryPayment.teacherId,
        month: salaryPayment.month,
        net: salaryPayment.net,
        method: salaryPayment.method,
      },
    });

    return res.status(201).json({ salaryPayment });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
