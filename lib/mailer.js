// lib/mailer.js
// Sends one plain-text email over SMTP, or saves it in data/outbox/ when SMTP is not set up.

const fs = require("fs");
const path = require("path");
const nodemailer = require("nodemailer");

const DEFAULT_FROM = "SlotCraft <no-reply@slotcraft.test>";

// Header values must stay on one line, or a CR/LF could start a new header (Bcc: ...).
function oneLine(value) {
  return String(value || "").replace(/[\r\n]+/g, " ").trim();
}

// Only safe characters in the file name (the reference and kind come from our own code).
function fileSafe(value) {
  return String(value || "none").replace(/[^A-Za-z0-9-]/g, "_");
}

function logFailure(error) {
  if (process.env.NODE_ENV !== "production") {
    console.error("Email not sent:", error.message);
  }
}

async function sendBySmtp(message) {
  // Settings are read at call time so the tests (and .env) can change them.
  const user = process.env.SMTP_USER;
  const port = Number(process.env.SMTP_PORT) || 587;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: port,
    secure: port === 465, // 465 is TLS from the start; 587 upgrades with STARTTLS
    auth: user ? { user: user, pass: process.env.SMTP_PASS || "" } : undefined,
    // Give up quickly on a dead server instead of waiting minutes.
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  await transport.sendMail({
    from: process.env.MAIL_FROM || DEFAULT_FROM,
    to: message.to,
    subject: message.subject,
    text: message.text,
  });
}

async function saveToOutbox(message, kind, reference) {
  const dataFolder = process.env.DATA_DIR || path.join(__dirname, "..", "data");
  const outbox = path.join(dataFolder, "outbox");
  await fs.promises.mkdir(outbox, { recursive: true });
  // ":" is not allowed in Windows file names.
  const time = new Date().toISOString().replace(/:/g, "-");
  const file = path.join(outbox, `${time}-${fileSafe(reference)}-${fileSafe(kind)}.txt`);
  const content = `To: ${message.to}\nSubject: ${message.subject}\n\n${message.text}\n`;
  await fs.promises.writeFile(file, content, "utf8");
}

// Resolves to true when the email was sent or saved, false otherwise. Never rejects.
async function sendMail({ to, subject, text, kind, reference } = {}) {
  try {
    const message = { to: oneLine(to), subject: oneLine(subject), text: String(text || "") };
    if (!message.to) {
      throw new Error("no recipient");
    }
    if (process.env.SMTP_HOST) {
      await sendBySmtp(message);
    } else {
      await saveToOutbox(message, kind, reference);
    }
    return true;
  } catch (error) {
    logFailure(error);
    return false;
  }
}

module.exports = { sendMail };
