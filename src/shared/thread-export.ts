import type { Thread } from './types'

/** Human-readable transcript; intentionally omits hidden thinking, raw tool inputs and sessions. */
export function threadMarkdown(thread: Thread): string {
  const lines = [`# ${thread.title.replace(/[\r\n]+/g, ' ')}`, '', 'Exported from Brickyard. Hidden thinking and raw tool payloads are omitted.', '']
  for (const message of thread.messages) {
    lines.push(`## ${message.role === 'user' ? 'You' : 'Assistant'}`, '')
    for (const part of message.parts) if (part.type === 'text') lines.push(part.text, '')
    if (message.error) lines.push(`Error: ${message.error}`, '')
    if (message.role === 'assistant') {
      const details: string[] = []
      if (message.providerId) details.push(`Provider: ${message.providerId}`)
      if (message.model) details.push(`Model: ${message.model}`)
      if (message.costUsd !== undefined) details.push(`Reported USD: ${message.costUsd}`)
      if (details.length) lines.push(details.join(' · '), '')
    }
    lines.push('---', '')
  }
  return lines.join('\n')
}

export function transcriptFilename(title: string): string {
  return (title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'conversation') + '.md'
}
