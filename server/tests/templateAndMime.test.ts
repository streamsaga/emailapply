import { describe, expect, it } from 'vitest'
import { renderTemplate } from '../src/services/templateEngine.js'
import { buildMimeMessage } from '../src/services/mimeBuilder.js'

describe('template engine', () => {
  it('renders all supported dynamic variables into subject, text, and escaped HTML', () => {
    const res = renderTemplate(
      'Application for {{job_position}} at {{company_name}}',
      'Hi {{hr_name}} at {{company_name}}, role={{job_type}}, site={{company_website}}, note={{custom_message}}, me={{sender_name}} ({{sender_email}}, {{sender_phone}}), portfolio={{portfolio_url}}',
      {
        company_name: 'Acme <Corp>',
        hr_name: 'Maya',
        job_position: 'Frontend Engineer',
        job_type: 'Full-time',
        company_website: 'https://acme.test',
        custom_message: 'Loved your launch.',
        sender_name: 'Aarav Patel',
        sender_email: 'aarav@example.com',
        sender_phone: '+1 555-0100',
        portfolio_url: 'https://aarav.dev',
      },
    )

    expect(res.subject).toBe('Application for Frontend Engineer at Acme <Corp>')
    expect(res.text).toContain('Hi Maya')
    expect(res.html).toContain('Acme &lt;Corp&gt;')
    expect(res.missingVariables).toEqual([])
    expect(res.unknownVariables).toEqual([])
  })

  it('detects missing and unknown variables and respects fallbacks', () => {
    const res = renderTemplate(
      'Role: {{job_position}} {{bogus_var}}',
      'Hi {{hr_name}} at {{company_name}}',
      { company_name: 'Stripe', hr_name: '', job_position: '' },
      { hr_name: 'Hiring Team' },
    )
    expect(res.usedFallbacks).toEqual(['hr_name'])
    expect(res.missingVariables).toEqual(['job_position'])
    expect(res.unknownVariables).toEqual(['bogus_var'])
    expect(res.text).toContain('Hi Hiring Team')
  })
})

describe('MIME builder', () => {
  it('builds base64url RFC 2822 multipart message with PDF attachment', () => {
    const fakePdf = Buffer.from('%PDF-1.4 sample resume content')
    const { rfcMessage, raw } = buildMimeMessage({
      from: 'aarav@example.com',
      to: 'maya@stripe.com',
      subject: 'Application — Frontend Engineer',
      text: 'Hello Maya',
      html: '<p>Hello Maya</p>',
      attachment: {
        filename: 'Aarav_Resume.pdf',
        mimeType: 'application/pdf',
        content: fakePdf,
      },
    })

    expect(rfcMessage).toContain('To: maya@stripe.com')
    expect(rfcMessage).toContain('Content-Disposition: attachment; filename="Aarav_Resume.pdf"')
    expect(rfcMessage).not.toMatch(/^Cc:/im)
    expect(rfcMessage).not.toMatch(/^Bcc:/im)
    expect(raw).not.toMatch(/[+/=]/) // valid base64url
  })

  it('rejects multiple recipients and CC/BCC headers', () => {
    expect(() =>
      buildMimeMessage({
        from: 'a@b.com',
        to: 'one@x.com, two@y.com',
        subject: 'Hi',
        text: 'Hi',
        html: '<p>Hi</p>',
      }),
    ).toThrow()

    expect(() =>
      buildMimeMessage({
        from: 'a@b.com',
        to: 'one@x.com',
        subject: 'Hi',
        text: 'Hi',
        html: '<p>Hi</p>',
        headers: { Bcc: 'hidden@z.com' },
      }),
    ).toThrow(/CC and BCC/i)
  })
})
