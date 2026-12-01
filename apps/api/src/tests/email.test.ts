import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { afterEach, describe, test } from 'node:test';
import { prisma } from '../db';
import { deliverPending, MAX_ATTEMPTS, smtpSender, smtpSettings, type Mail } from '../features/email/deliver';
import { EMAILS_PER_ADDRESS_PER_HOUR } from '../features/email/outbox';
import { adult, call, useTestServer } from './helpers';

useTestServer();

const address = 'owner@example.test';
const register = () => call('/auth/register', adult(address));
const row = () => prisma.emailOutbox.findFirstOrThrow({ where: { toEmail: address }, orderBy: { createdAt: 'asc' } });
/** Switches real sending on, as a configured server would. Nothing connects unless a test sends. */
const configured = () => {
  process.env.SMTP_HOST = 'smtp.invalid';
};
const inbox = () => {
  const received: Mail[] = [];
  return { received, send: async (mail: Mail) => void received.push(mail) };
};
const due = () => prisma.emailOutbox.updateMany({ where: { nextAttemptAt: { not: null } }, data: { nextAttemptAt: new Date(Date.now() - 1000) } });

afterEach(() => {
  process.env.SMTP_HOST = '';
});

describe('email delivery', () => {
  test('without a server configured, mail stays in the outbox and is never queued', async () => {
    await register();
    const kept = await row();
    assert.equal(kept.nextAttemptAt, null);
    assert.match(kept.body, /verify-email\?token=/);
    const { received, send } = inbox();
    // Configuring a server later must not send what piled up before.
    configured();
    await deliverPending(send);
    assert.deepEqual(received, []);
  });

  test('a queued message is sent once, and its link is then forgotten', async () => {
    configured();
    await register();
    const { received, send } = inbox();
    await deliverPending(send);
    await deliverPending(send);
    assert.equal(received.length, 1);
    assert.deepEqual([received[0]!.to, received[0]!.subject], [address, 'Verify your email']);
    assert.match(received[0]!.text, /verify-email\?token=/);
    const sent = await row();
    assert.ok(sent.sentAt);
    assert.deepEqual([sent.nextAttemptAt, sent.body], [null, '']);
  });

  test('a failure is retried later, then given up, without logging the address', async (t) => {
    configured();
    await register();
    const log = t.mock.method(console, 'error', () => {});
    let tries = 0;
    const refuse = async () => {
      tries++;
      throw Object.assign(new Error(`550 no such user ${address}`), { code: 'EENVELOPE', responseCode: 550 });
    };
    await deliverPending(refuse);
    await deliverPending(refuse);
    assert.equal(tries, 1, 'the next try waits');
    const waiting = await row();
    assert.ok(waiting.nextAttemptAt! > new Date() && waiting.body.includes('token='));

    for (let i = 1; i < MAX_ATTEMPTS; i++) {
      await due();
      await deliverPending(refuse);
    }
    const given = await row();
    assert.deepEqual([tries, given.attempts, given.nextAttemptAt, given.sentAt, given.body], [MAX_ATTEMPTS, MAX_ATTEMPTS, null, null, '']);
    const logged = log.mock.calls.map((c) => String(c.arguments)).join('\n');
    assert.match(logged, /EENVELOPE 550/);
    assert.doesNotMatch(logged, /@|token/);
  });

  test('two servers working at once send each message once', async () => {
    configured();
    await prisma.emailOutbox.createMany({
      data: Array.from({ length: 12 }, (_, i) => ({ toEmail: `p${i}@example.test`, subject: 's', body: 'b', nextAttemptAt: new Date(Date.now() - 1000) })),
    });
    const { received, send } = inbox();
    await Promise.all([deliverPending(send), deliverPending(send)]);
    assert.equal(received.length, 12);
    assert.equal(new Set(received.map((m) => m.to)).size, 12);
  });

  test('one address cannot be flooded', async () => {
    configured();
    await register();
    for (let i = 0; i < EMAILS_PER_ADDRESS_PER_HOUR + 2; i++) {
      assert.equal((await call('/auth/forgot-password', { email: address })).status, 202);
    }
    const { received, send } = inbox();
    await deliverPending(send);
    assert.equal(received.length, EMAILS_PER_ADDRESS_PER_HOUR);
    assert.equal(await prisma.emailOutbox.count({ where: { sentAt: null, body: { not: '' } } }), 0, 'no unused link is left lying around');
  });

  test('settings are checked, and anything off this machine must be encrypted', () => {
    const base = { SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'app@example.com' };
    assert.equal(smtpSettings({}), null);
    assert.equal(smtpSettings({ SMTP_HOST: '' }), null);
    assert.throws(() => smtpSettings({ SMTP_HOST: 'smtp.example.com' }), /SMTP_FROM/);
    assert.throws(() => smtpSettings({ ...base, SMTP_USER: 'u' }), /both/);
    assert.throws(() => smtpSettings({ ...base, SMTP_PASSWORD: 'p' }), /both/);
    assert.throws(() => smtpSettings({ ...base, SMTP_PORT: 'mail' }), /port/);
    const usual = smtpSettings(base)!.transport;
    assert.deepEqual([usual.port, usual.secure, usual.requireTLS, usual.auth], [587, false, true, undefined]);
    const tls = smtpSettings({ ...base, SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASSWORD: 'p' })!.transport;
    assert.deepEqual([tls.secure, tls.requireTLS, tls.auth], [true, false, { user: 'u', pass: 'p' }]);
    assert.equal(smtpSettings({ ...base, SMTP_HOST: 'localhost', SMTP_PORT: '1025' })!.transport.requireTLS, false);
  });

  test('a message reaches an SMTP server', async () => {
    const received: string[] = [];
    // Just enough of the protocol to accept one message.
    const server = createServer((socket) => {
      let pending = '';
      let message: string | null = null;
      socket.write('220 test\r\n');
      socket.on('data', (chunk) => {
        pending += chunk;
        for (let end = pending.indexOf('\r\n'); end !== -1; end = pending.indexOf('\r\n')) {
          const line = pending.slice(0, end);
          pending = pending.slice(end + 2);
          if (message !== null) {
            if (line === '.') {
              received.push(message);
              message = null;
              socket.write('250 ok\r\n');
            } else message += `${line}\n`;
          } else if (line === 'DATA') {
            message = '';
            socket.write('354 go\r\n');
          } else if (line === 'QUIT') socket.end('221 bye\r\n');
          else socket.write('250 ok\r\n');
        }
      });
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      configured();
      await register();
      const settings = smtpSettings({ SMTP_HOST: '127.0.0.1', SMTP_PORT: String((server.address() as AddressInfo).port), SMTP_FROM: 'PET <app@example.test>' })!;
      await deliverPending(smtpSender(settings));
      assert.equal(received.length, 1);
      assert.match(received[0]!, /To: owner@example\.test/);
      assert.match(received[0]!, /Subject: Verify your email/);
      assert.match(received[0]!, /verify-email\?token/);
      assert.ok((await row()).sentAt);
    } finally {
      server.close();
    }
  });
});
