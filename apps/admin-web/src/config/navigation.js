export const NAV_ITEMS = [
  { label: 'Dashboard', path: '/', icon: 'dashboard', permission: null, exact: true },
  { label: 'Students', path: '/students', icon: 'school', permission: 'students' },
  { label: 'Teachers', path: '/teachers', icon: 'person_book', permission: 'teachers' },
  { label: 'Batches', path: '/batches', icon: 'groups', permission: 'batches' },
  { label: 'Attendance', path: '/attendance', icon: 'event_available', permission: 'attendance' },
  { label: 'Fees', path: '/fees', icon: 'payments', permission: 'fees' },
  { label: 'Salary', path: '/salary', icon: 'account_balance_wallet', permission: 'salary' },
  { label: 'Announcements', path: '/announcements', icon: 'campaign', permission: 'announcements' },
  { label: 'Tickets', path: '/tickets', icon: 'support_agent', permission: 'tickets' },
  { label: 'Audit Logs', path: '/audit', icon: 'history', permission: 'audit' },
  { label: 'Users', path: '/users', icon: 'manage_accounts', permission: 'settings' },
  { label: 'Settings', path: '/settings', icon: 'settings', permission: 'settings' },
];
