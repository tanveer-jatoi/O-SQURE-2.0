const ROLES = ['admin', 'teacher', 'student'];

const PERMISSION_SECTIONS = [
  'students',
  'teachers',
  'batches',
  'attendance',
  'fees',
  'salary',
  'announcements',
  'tickets',
  'audit',
  'settings',
];

const USER_STATUSES = ['active', 'disabled', 'locked'];
const STUDENT_STATUSES = ['active', 'frozen', 'dropped', 'completed'];
const TEACHER_STATUSES = ['active', 'inactive'];
const BATCH_STATUSES = ['active', 'completed', 'cancelled'];
const ENROLLMENT_STATUSES = ['active', 'left', 'completed'];

const ATTENDANCE_PERSON_TYPES = ['student', 'teacher'];
const ATTENDANCE_STATUSES = ['present', 'late', 'absent', 'leave'];
const ATTENDANCE_SOURCES = ['scanner', 'manual'];

const VOUCHER_STATUSES = ['unpaid', 'partial', 'paid', 'cancelled'];
const PAYMENT_METHODS = ['cash', 'bank', 'jazzcash', 'easypaisa'];
const PAYMENT_STATUSES = ['pending', 'approved', 'rejected', 'reversed'];

const ANNOUNCEMENT_AUDIENCES = ['all', 'students', 'teachers', 'batches'];
const ANNOUNCEMENT_STATUSES = ['draft', 'published', 'archived'];

const DISCOUNT_TYPES = ['none', 'flat', 'percent'];
const LATE_FINE_TYPES = ['flat', 'perDay'];
const TICKET_TYPES = ['feedback', 'query', 'request', 'suggestion', 'complaint', 'support'];
const TICKET_STATUSES = ['open', 'in_progress', 'resolved', 'closed'];

module.exports = {
  ROLES,
  PERMISSION_SECTIONS,
  USER_STATUSES,
  STUDENT_STATUSES,
  TEACHER_STATUSES,
  BATCH_STATUSES,
  ENROLLMENT_STATUSES,
  ATTENDANCE_PERSON_TYPES,
  ATTENDANCE_STATUSES,
  ATTENDANCE_SOURCES,
  VOUCHER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_STATUSES,
  DISCOUNT_TYPES,
  LATE_FINE_TYPES,
  TICKET_TYPES,
  TICKET_STATUSES,
};
