const express = require('express');
const auth = require('../middleware/auth');
const requireRole = require('../middleware/requireRole');
const requirePermission = require('../middleware/requirePermission');
const validate = require('../middleware/validate');
const { Setting } = require('../models');
const { updateSettingsSchema } = require('../validators/academics');

const router = express.Router();

router.use(auth, requireRole('admin'), requirePermission('settings'));

async function getOrCreateSettings() {
  return Setting.findOneAndUpdate(
    { key: 'default' },
    { $setOnInsert: { key: 'default' } },
    { upsert: true, new: true }
  );
}

router.get('/', async (_req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    return res.status(200).json({ settings });
  } catch (err) {
    return next(err);
  }
});

router.patch('/', validate(updateSettingsSchema), async (req, res, next) => {
  try {
    const settings = await getOrCreateSettings();
    const before = settings.toObject();

    const fields = [
      'dueDay',
      'lateFine',
      'officialCheckIn',
      'graceMinutes',
      'offDays',
      'rollNoPrefix',
      'nextRollNo',
      'absentCutoff',
    ];
    for (const field of fields) {
      if (req.body[field] !== undefined) {
        settings[field] = req.body[field];
      }
    }

    await settings.save();

    await req.audit({
      action: 'SETTINGS_UPDATED',
      entityType: 'Setting',
      entityId: settings._id,
      before,
      after: settings.toObject(),
    });

    return res.status(200).json({ settings });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
