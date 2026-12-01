import nodemailer from 'nodemailer';
import { prisma } from '../../db';

export type Mail = { to: string; subject: string; text: string };
export type Send = (mail: Mail) => Promise<unknown>;

/** After this many failed tries (about three hours) a message is given up. */
export const MAX_ATTEMPTS = 8;
const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

/** The SMTP settings, or null when there are none. A half-filled set stops the server rather than losing mail. */
export function smtpSettings(env: Record<string, string | undefined> = process.env) {
  const { SMTP_HOST: host, SMTP_FROM: from, SMTP_USER: user, SMTP_PASSWORD: pass } = env;
  if (!host) return null;
  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('SMTP_PORT must be a port number.');
  if (!from) throw new Error('SMTP_FROM is required when SMTP_HOST is set.');
  if (!user !== !pass) throw new Error('Set both SMTP_USER and SMTP_PASSWORD, or neither.');
  // Port 465 is encrypted from the start. Any other port must switch to encryption before anything
  // is sent, except to a test server on this machine.
  const secure = port === 465;
  return {
    from,
    transport: {
      host,
      port,
      secure,
      requireTLS: !secure && !LOCAL_HOSTS.includes(host),
      auth: user ? { user, pass: pass! } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    },
  };
}

export function smtpSender({ from, transport }: NonNullable<ReturnType<typeof smtpSettings>>): Send {
  const mailer = nodemailer.createTransport(transport);
  return (mail) => mailer.sendMail({ from, ...mail });
}

type Due = { id: string; toEmail: string; subject: string; body: string; attempts: number };

/**
 * Takes one due message and books its next try before sending, so no other server sends it meanwhile and
 * a crash only delays it. The wait doubles from one minute up to an hour.
 */
const claim = () => prisma.$queryRaw<Due[]>`
  UPDATE email_outbox
     SET attempts = attempts + 1,
         next_attempt_at = (now() AT TIME ZONE 'utc') + make_interval(mins => LEAST(power(2, attempts), 60)::int)
   WHERE id = (SELECT id FROM email_outbox
                WHERE next_attempt_at <= (now() AT TIME ZONE 'utc')
                ORDER BY next_attempt_at LIMIT 1 FOR UPDATE SKIP LOCKED)
  RETURNING id, to_email AS "toEmail", subject, body, attempts`;

/** The link in a message is a key to the account, so the text is not kept once there is nothing left to send. */
const finish = (id: string, sentAt: Date | null) =>
  prisma.emailOutbox.update({ where: { id }, data: { sentAt, nextAttemptAt: null, body: '' } });

/** Sends what is due. Delivery is at least once: a crash straight after sending can send a message twice. */
export async function deliverPending(send: Send, batch = 20) {
  for (let i = 0; i < batch; i++) {
    const [due] = await claim();
    if (!due) return;
    try {
      await send({ to: due.toEmail, subject: due.subject, text: due.body });
    } catch (error) {
      const { code, responseCode } = error as { code?: string; responseCode?: number };
      // Codes only: the error text can hold the address.
      console.error(`Email ${due.id} not sent, attempt ${due.attempts}: ${code ?? 'ERROR'} ${responseCode ?? ''}`);
      if (due.attempts >= MAX_ATTEMPTS) await finish(due.id, null);
      continue;
    }
    await finish(due.id, new Date());
  }
}

/** Looks for due messages every few seconds. Messages are only visible here once their transaction has committed. */
export function startEmailDelivery(send: Send, everyMs = 5000) {
  let busy = false;
  const timer = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await deliverPending(send);
    } catch (error) {
      console.error(`Email delivery could not run: ${(error as { code?: string }).code ?? 'ERROR'}`);
    } finally {
      busy = false;
    }
  }, everyMs);
  return () => clearInterval(timer);
}
