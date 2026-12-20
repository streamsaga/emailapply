export interface ParsedCSV {
  headers: string[]
  rows: string[][]
}

export function parseCSVText(text: string): ParsedCSV {
  const lines: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const next = text[i + 1]

    if (char === '"') {
      if (inQuotes && next === '"') {
        cell += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (char === ',' && !inQuotes) {
      row.push(cell.trim())
      cell = ''
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') i++
      row.push(cell.trim())
      if (row.some((v) => v.length > 0)) {
        lines.push(row)
      }
      row = []
      cell = ''
    } else {
      cell += char
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell.trim())
    if (row.some((v) => v.length > 0)) {
      lines.push(row)
    }
  }

  if (lines.length === 0) {
    return { headers: [], rows: [] }
  }

  return {
    headers: lines[0],
    rows: lines.slice(1),
  }
}

export const SAMPLE_CSV = `Company Name,HR Contact,Email Address,Job Position,Job Type,Location
Cloudflare,Devon Brooks,devon.brooks@cloudflare.com,Frontend Systems Engineer,Full-time,Austin TX
Retool,Nadia Okafor,n.okafor@retool.com,Software Engineer New Grad,Graduate Role,San Francisco CA
Raycast,Thomas Lindholm,careers@raycast.com,Product Engineer,Full-time,London UK
Mistral AI,Claire Dubois,claire@mistral.ai,Applied AI Intern,Internship,Paris FR
Supabase,Bad Email Entry,not-an-email,Full Stack Engineer,Full-time,Remote
Linear,Hannah Mercer,hannah@linear.app,Frontend Engineer,Full-time,Remote`
