const nodemailer = require('nodemailer');
const env = require('../config/env');
const { EmailLog } = require('../models');

let gmailTransport;
function getGmailTransport() {
  if (!gmailTransport) {
    gmailTransport = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_APP_PASSWORD,
      },
    });
  }
  return gmailTransport;
}

async function sendViaGmail({ to, subject, html, text }) {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) {
    throw new Error('EMAIL_USER or EMAIL_APP_PASSWORD is not set');
  }
  const info = await getGmailTransport().sendMail({
    from: env.emailFrom,
    to,
    subject,
    html,
    text,
  });
  return info.messageId || null;
}

async function sendViaResend({ to, subject, html, text }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.emailApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: env.emailFrom, to: [to], subject, html, text }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Resend API error (${res.status})`);
  }
  return data.id || null;
}

async function sendViaBrevo({ to, subject, html, text }) {
  const match = env.emailFrom.match(/^(.*)<(.+)>$/);
  const sender = match
    ? { name: match[1].trim().replace(/^"|"$/g, ''), email: match[2].trim() }
    : { name: 'Osqure', email: env.emailFrom };

  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.emailApiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || `Brevo API error (${res.status})`);
  }
  return data.messageId || null;
}

async function sendEmail({ to, template, subject, html, text }) {
  const provider = String(env.emailProvider || '').toLowerCase();

  if (provider !== 'gmail' && !env.emailApiKey) {
    await EmailLog.create({
      to,
      template,
      status: 'sent',
      providerMessageId: 'dev-noop',
      error: null,
    });
    return { skipped: true, providerMessageId: 'dev-noop' };
  }

  try {
    let providerMessageId;
    if (provider === 'gmail') {
      providerMessageId = await sendViaGmail({ to, subject, html, text });
    } else if (provider === 'brevo') {
      providerMessageId = await sendViaBrevo({ to, subject, html, text });
    } else {
      providerMessageId = await sendViaResend({ to, subject, html, text });
    }

    await EmailLog.create({
      to,
      template,
      status: 'sent',
      providerMessageId,
      error: null,
    });
    return { skipped: false, providerMessageId };
  } catch (err) {
    console.error('Email send failed:', err.message);
    await EmailLog.create({
      to,
      template,
      status: 'failed',
      providerMessageId: null,
      error: err.message,
    });
    throw err;
  }
}

async function sendPasswordResetEmail({ to, fullName, resetUrl }) {
  return sendEmail({
    to,
    template: 'password-reset',
    subject: 'Reset your Osqure password',
    text: `Hello ${fullName || 'User'},\n\nUse this link to reset your Osqure password (valid for 15 minutes):\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>Hello ${fullName || 'User'},</p><p>Click the link below to reset your Osqure password. This link is valid for <strong>15 minutes</strong> and can only be used once:</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
  });
}

async function sendPasswordChangedEmail({ to, fullName }) {
  return sendEmail({
    to,
    template: 'password-changed',
    subject: 'Your Osqure password was changed',
    text: `Hello ${fullName || 'User'},\n\nYour Osqure account password was just changed. If this was not you, contact your school administrator immediately.`,
    html: `<p>Hello ${fullName || 'User'},</p><p>Your Osqure account password was just changed. If this was not you, please contact your school administrator immediately.</p>`,
  });
}

module.exports = {
  sendEmail,
  sendPasswordResetEmail,
  sendPasswordChangedEmail,
};