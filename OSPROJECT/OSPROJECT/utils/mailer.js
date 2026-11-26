const nodemailer = require('nodemailer');

let transporter = null;
if (process.env.SMTP_HOST) {
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}

exports.sendResetMail = async (to, link) => {
  if (!transporter) {
    // No SMTP configured (normal for a lab PC): show the link in the server console.
    console.log(`\n[DEV] Password reset link for ${to}:\n${link}\n`);
    return;
  }
  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.SMTP_USER,
    to,
    subject: 'Reset your SchedSim password',
    text: `Open this link to choose a new password (valid for 30 minutes):\n${link}\n\nIf you did not ask for this, ignore this email.`,
    html: `<p>Open this link to choose a new password (valid for 30 minutes):</p><p><a href="${link}">${link}</a></p><p>If you did not ask for this, ignore this email.</p>`,
  });
};
