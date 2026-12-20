import crypto from 'node:crypto'

export interface MimeAttachment {
  filename: string
  mimeType: string
  content: Buffer
}

export interface BuildMimeOptions {
  from: string
  to: string
  subject: string
  text: string
  html: string
  attachment?: MimeAttachment
  replyTo?: string
  headers?: Record<string, string>
}

function encodeHeaderValue(value: string): string {
  // RFC 2047 UTF-8 encoded-word when non-ASCII characters appear
  const sanitized = value.replace(/[\r\n]+/g, ' ').trim()
  if (/^[\x20-\x7E]*$/.test(sanitized)) return sanitized
  return `=?UTF-8?B?${Buffer.from(sanitized, 'utf8').toString('base64')}?=`
}

function wrapBase64(input: string): string {
  return input.replace(/(.{76})/g, '$1\r\n')
}

export function toBase64Url(input: string | Buffer): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/**
 * Builds an individual RFC 2822 MIME message encoded for Gmail users.messages.send.
 * Deliberately rejects multiple recipients or CC/BCC headers to guarantee 1:1 personalized sends.
 */
export function buildMimeMessage(opts: BuildMimeOptions): { raw: string; rfcMessage: string } {
  const to = opts.to.trim()
  if (!to || to.includes(',') || to.includes(';') || /[\r\n]/.test(to)) {
    throw new Error('Exactly one valid recipient email address is required per message.')
  }

  const from = opts.from.replace(/[\r\n]+/g, ' ').trim()
  const altBoundary = `=_alt_${crypto.randomBytes(12).toString('hex')}`
  const mixedBoundary = `=_mix_${crypto.randomBytes(12).toString('hex')}`

  const headers: string[] = [
    `From: ${from}`,
    `To: ${to}`,
    `Subject: ${encodeHeaderValue(opts.subject)}`,
    'MIME-Version: 1.0',
  ]

  if (opts.replyTo) {
    headers.push(`Reply-To: ${opts.replyTo.replace(/[\r\n]+/g, ' ').trim()}`)
  }

  if (opts.headers) {
    for (const [k, v] of Object.entries(opts.headers)) {
      const lower = k.toLowerCase()
      if (lower === 'cc' || lower === 'bcc') {
        throw new Error('CC and BCC headers are disallowed for ApplyFlow campaigns.')
      }
      headers.push(`${k}: ${v.replace(/[\r\n]+/g, ' ').trim()}`)
    }
  }

  const textPart = [
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(Buffer.from(opts.text, 'utf8').toString('base64')),
  ].join('\r\n')

  const htmlPart = [
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    wrapBase64(Buffer.from(opts.html, 'utf8').toString('base64')),
  ].join('\r\n')

  const altBody = [textPart, htmlPart, `--${altBoundary}--`].join('\r\n')

  let rfcMessage: string
  if (opts.attachment) {
    const safeFilename = opts.attachment.filename.replace(/["\r\n\\]/g, '_')
    rfcMessage = [
      ...headers,
      `Content-Type: multipart/mixed; boundary="${mixedBoundary}"`,
      '',
      `--${mixedBoundary}`,
      `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      '',
      altBody,
      '',
      `--${mixedBoundary}`,
      `Content-Type: ${opts.attachment.mimeType}; name="${safeFilename}"`,
      'Content-Transfer-Encoding: base64',
      `Content-Disposition: attachment; filename="${safeFilename}"`,
      '',
      wrapBase64(opts.attachment.content.toString('base64')),
      '',
      `--${mixedBoundary}--`,
      '',
    ].join('\r\n')
  } else {
    rfcMessage = [
      ...headers,
      `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      '',
      altBody,
      '',
    ].join('\r\n')
  }

  return {
    rfcMessage,
    raw: toBase64Url(rfcMessage),
  }
}
