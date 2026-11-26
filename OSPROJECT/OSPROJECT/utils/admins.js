// Admin accounts are chosen with ADMIN_EMAILS in the .env file (comma separated).
exports.adminEmails = () =>
  (process.env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
exports.isAdminEmail = email => exports.adminEmails().includes(String(email).toLowerCase());
