const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const { apiLimiter } = require('./middleware/rateLimit');
const { attachAudit } = require('./middleware/audit');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const auditRoutes = require('./routes/audit');
const userRoutes = require('./routes/users');
const studentRoutes = require('./routes/students');
const teacherRoutes = require('./routes/teachers');
const courseRoutes = require('./routes/courses');
const batchRoutes = require('./routes/batches');
const enrollmentRoutes = require('./routes/enrollments');
const settingRoutes = require('./routes/settings');
const attendanceRoutes = require('./routes/attendance');
const feeRoutes = require('./routes/fees');
const salaryRoutes = require('./routes/salary');
const dashboardRoutes = require('./routes/dashboard');
const announcementRoutes = require('./routes/announcements');
const ticketRoutes = require('./routes/tickets');
const meRoutes = require('./routes/me');
const teacherSelfRoutes = require('./routes/teacher');

const app = express();
app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());
app.use(attachAudit);
app.use('/api/v1', apiLimiter);

app.use('/api/v1/health', healthRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/audit', auditRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/students', studentRoutes);
app.use('/api/v1/teachers', teacherRoutes);
app.use('/api/v1/courses', courseRoutes);
app.use('/api/v1/batches', batchRoutes);
app.use('/api/v1/enrollments', enrollmentRoutes);
app.use('/api/v1/settings', settingRoutes);
app.use('/api/v1/attendance', attendanceRoutes);
app.use('/api/v1/fees', feeRoutes);
app.use('/api/v1/salary', salaryRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/announcements', announcementRoutes);
app.use('/api/v1/tickets', ticketRoutes);
app.use('/api/v1/me', meRoutes);
app.use('/api/v1/teacher', teacherSelfRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
