import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import './Messenger.css'
import type { User, AppData, Training, Match, Tactic } from '../types'
import { getToken } from '../services/storage'

type WidgetType = 'training' | 'match' | 'tactic'
type Envelope =
  | { kind: 'message'; text: string; replyTo?: string; font?: string }
  | { kind: 'edit'; targetId: string; text: string }
  | { kind: 'reaction'; targetId: string; emoji: string }
  | { kind: 'delete'; targetId: string }
  | { kind: 'poll'; question: string; options: string[] }
  | { kind: 'vote'; targetId: string; option: number }
  | { kind: 'widget'; widgetType: WidgetType; item: Record<string, unknown> }
  | { kind: 'shiron'; query: string; answer: string }

type ShironActionCard = {
  id: string
  type: 'create_announcement'
  title: string
  body: string
  expiresAt: number
}

type Message = {
  id: string
  senderId: string
  senderName: string
  senderRole: string
  text: string
  createdAt: string
  replyTo?: string
  font?: string
  payload?: Envelope
  senderIsBot?: boolean
  privateShiron?: boolean
  pendingAction?: ShironActionCard
}
type ReactionMap = Record<string, Record<string, string[]>>
type VoteMap = Record<string, Record<string, number>>
type SocketEvent =
  | { type: 'history'; messages: Message[] }
  | { type: 'message'; message: Message }
  | { type: 'data_updated'; revision: number }
  | { type: 'error'; message: string }
type ShironResponse = {
  success?: boolean
  answer?: string
  error?: string
  model?: string
  engineVersion?: string
  pendingAction?: ShironActionCard
  scope?: 'private' | 'group'
}
type ShironHistoryResponse = {
  success?: boolean
  history?: Array<{
    role: 'user' | 'assistant'
    content: string
    createdAt: string
    action?: ShironActionCard
  }>
}
type ShironActionResponse = {
  success?: boolean
  error?: string
  message?: string
  announcement?: { id: string; title: string; body: string }
}

const PREFIX = '\u2063XVR1:'
const EMOJIS = ['👍', '❤️', '😂', '🔥', '⚽', '👏']
const FONTS = ['inherit', 'Tahoma', 'Arial', 'serif', 'monospace']
const MAX_ENVELOPE_LENGTH = 6000

function pack(data: Envelope): string {
  return PREFIX + JSON.stringify(data)
}

function unpack(value: string): Envelope | null {
  if (!value.startsWith(PREFIX)) return null
  try {
    return JSON.parse(value.slice(PREFIX.length)) as Envelope
  } catch {
    return null
  }
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'زمان نامشخص'
  return date.toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' })
}

function toVisibleMessage(message: Message, payload: Envelope | null): Message | null {
  if (!payload) return message
  switch (payload.kind) {
    case 'message':
      return { ...message, text: payload.text, replyTo: payload.replyTo, font: payload.font, payload }
    case 'shiron':
      return { ...message, senderName: 'شیرون', senderRole: 'bot', senderIsBot: true, text: payload.answer, payload }
    case 'poll':
      return { ...message, text: payload.question, payload }
    case 'widget':
      return { ...message, text: String(payload.item.title ?? payload.item.name ?? 'محتوای باشگاه'), payload }
    default:
      return null
  }
}

function replayHistory(messages: Message[]) {
  const visibleById = new Map<string, Message>()
  const order: string[] = []
  const reactions: ReactionMap = {}
  const votes: VoteMap = {}

  for (const message of messages) {
    const payload = unpack(message.text)

    if (payload?.kind === 'delete') {
      visibleById.delete(payload.targetId)
      delete reactions[payload.targetId]
      delete votes[payload.targetId]
      continue
    }

    if (payload?.kind === 'edit') {
      const target = visibleById.get(payload.targetId)
      if (target && target.senderId === message.senderId && !target.senderIsBot) {
        visibleById.set(target.id, {
          ...target,
          text: payload.text,
          payload: { kind: 'message', text: payload.text, font: target.font }
        })
      }
      continue
    }

    if (payload?.kind === 'reaction') {
      const target = reactions[payload.targetId] ??= {}
      const users = target[payload.emoji] ??= []
      target[payload.emoji] = users.includes(message.senderId)
        ? users.filter(id => id !== message.senderId)
        : [...users, message.senderId]
      continue
    }

    if (payload?.kind === 'vote') {
      const target = votes[payload.targetId] ??= {}
      target[message.senderId] = payload.option
      continue
    }

    const item = toVisibleMessage(message, payload)
    if (item && !visibleById.has(item.id)) {
      visibleById.set(item.id, item)
      order.push(item.id)
    }
  }

  return {
    items: order.flatMap(id => {
      const item = visibleById.get(id)
      return item ? [item] : []
    }),
    reactions,
    votes
  }
}


function renderShironInline(value: string): ReactNode[] {
  const output: ReactNode[] = []
  let remaining = value
  let key = 0

  while (remaining.length > 0) {
    const markers = [
      { token: '**', kind: 'bold' },
      { token: String.fromCharCode(96), kind: 'code' },
      { token: '*', kind: 'italic' }
    ]
    const found = markers
      .map(marker => ({ ...marker, index: remaining.indexOf(marker.token) }))
      .filter(marker => marker.index >= 0)
      .sort((a, b) => a.index - b.index)[0]

    if (!found) {
      output.push(<span key={key++}>{remaining}</span>)
      break
    }

    if (found.index > 0) {
      output.push(<span key={key++}>{remaining.slice(0, found.index)}</span>)
      remaining = remaining.slice(found.index)
    }

    const closing = remaining.indexOf(found.token, found.token.length)
    if (closing < found.token.length) {
      output.push(<span key={key++}>{remaining.slice(0, found.token.length)}</span>)
      remaining = remaining.slice(found.token.length)
      continue
    }

    const content = remaining.slice(found.token.length, closing)
    if (found.kind === 'bold') {
      output.push(<strong key={key++}>{content}</strong>)
    } else if (found.kind === 'italic') {
      output.push(<em key={key++}>{content}</em>)
    } else {
      output.push(<code className="shiron-inline-code" key={key++}>{content}</code>)
    }
    remaining = remaining.slice(closing + found.token.length)
  }

  return output
}

function splitMarkdownTableRow(line: string): string[] {
  let value = line.trim()
  if (value.startsWith('|')) value = value.slice(1)
  if (value.endsWith('|')) value = value.slice(0, -1)
  return value.split('|').map(cell => cell.trim())
}

function isMarkdownTableDivider(line: string): boolean {
  const cells = splitMarkdownTableRow(line)
  return cells.length > 1 && cells.every(cell => /^:?-{3,}:?$/.test(cell))
}

function isMarkdownBlockStart(lines: string[], index: number): boolean {
  const line = lines[index] ?? ''
  return (
    /^\x60{3}/.test(line.trim()) ||
    /^#{1,4}\s/.test(line) ||
    /^\s*[-*+]\s+/.test(line) ||
    /^\s*\d+[.)]\s+/.test(line) ||
    /^\s*>\s?/.test(line) ||
    (index + 1 < lines.length && line.includes('|') && isMarkdownTableDivider(lines[index + 1]))
  )
}

function ShironRichText({ text }: { text: string }) {
  const lines = text.replace(/\r/g, '').split('\n')
  const blocks: ReactNode[] = []
  let index = 0

  while (index < lines.length) {
    const line = lines[index]

    if (!line.trim()) {
      index += 1
      continue
    }

    if (line.trim().startsWith('```')) {
      const codeLines: string[] = []
      index += 1
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        codeLines.push(lines[index])
        index += 1
      }
      if (index < lines.length) index += 1
      blocks.push(
        <pre className="shiron-code-block" key={blocks.length}>
          <code>{codeLines.join('\n')}</code>
        </pre>
      )
      continue
    }

    if (index + 1 < lines.length && line.includes('|') && isMarkdownTableDivider(lines[index + 1])) {
      const headers = splitMarkdownTableRow(line)
      index += 2
      const rows: string[][] = []
      while (index < lines.length && lines[index].includes('|') && lines[index].trim()) {
        rows.push(splitMarkdownTableRow(lines[index]))
        index += 1
      }
      blocks.push(
        <div className="shiron-table-scroll" key={blocks.length} role="region" aria-label="جدول پاسخ شیرون" tabIndex={0}>
          <table className="shiron-answer-table">
            <thead>
              <tr>{headers.map((cell, cellIndex) => <th key={cellIndex}>{renderShironInline(cell)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {headers.map((_, cellIndex) => (
                    <td key={cellIndex}>{renderShironInline(row[cellIndex] ?? '—')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/)
    if (heading) {
      const level = Math.min(heading[1].length, 4)
      const content = renderShironInline(heading[2])
      if (level === 1) blocks.push(<h3 key={blocks.length}>{content}</h3>)
      else if (level === 2) blocks.push(<h4 key={blocks.length}>{content}</h4>)
      else blocks.push(<h5 key={blocks.length}>{content}</h5>)
      index += 1
      continue
    }

    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = []
      while (index < lines.length && /^\s*[-*+]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*[-*+]\s+/, ''))
        index += 1
      }
      blocks.push(
        <ul key={blocks.length}>
          {items.map((item, itemIndex) => <li key={itemIndex}>{renderShironInline(item)}</li>)}
        </ul>
      )
      continue
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = []
      while (index < lines.length && /^\s*\d+[.)]\s+/.test(lines[index])) {
        items.push(lines[index].replace(/^\s*\d+[.)]\s+/, ''))
        index += 1
      }
      blocks.push(
        <ol key={blocks.length}>
          {items.map((item, itemIndex) => <li key={itemIndex}>{renderShironInline(item)}</li>)}
        </ol>
      )
      continue
    }

    if (/^\s*>\s?/.test(line)) {
      const quote: string[] = []
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*>\s?/, ''))
        index += 1
      }
      blocks.push(<blockquote key={blocks.length}>{quote.map(renderShironInline).map((part, partIndex) => <div key={partIndex}>{part}</div>)}</blockquote>)
      continue
    }

    const paragraph: string[] = [line]
    index += 1
    while (index < lines.length && lines[index].trim() && !isMarkdownBlockStart(lines, index)) {
      paragraph.push(lines[index])
      index += 1
    }
    blocks.push(<p key={blocks.length}>{renderShironInline(paragraph.join('\n'))}</p>)
  }

  return <div className="shiron-rich-content" dir="auto">{blocks}</div>
}

function widgetHeading(type: WidgetType): string {
  if (type === 'training') return 'برنامه تمرین'
  if (type === 'match') return 'اطلاعات مسابقه'
  return 'تاکتیک تیم'
}

function widgetSummary(type: WidgetType, item: Record<string, unknown>): string[] {
  if (type === 'training') {
    return [
      `تاریخ: ${String(item.date ?? 'ثبت نشده')}`,
      `ساعت: ${String(item.time ?? 'ثبت نشده')}`,
      `مکان: ${String(item.location ?? 'ثبت نشده')}`,
      ...(item.notes ? [String(item.notes)] : [])
    ]
  }
  if (type === 'match') {
    const score = item.ourScore !== null && item.ourScore !== undefined
      ? `نتیجه: ${String(item.ourScore)} - ${String(item.theirScore ?? '؟')}`
      : 'نتیجه: هنوز ثبت نشده'
    return [
      `حریف: ${String(item.opponent ?? 'ثبت نشده')}`,
      `تاریخ: ${String(item.date ?? 'ثبت نشده')}`,
      `مکان: ${String(item.venue ?? 'ثبت نشده')}`,
      score
    ]
  }
  return [
    `آرایش: ${String(item.formation ?? 'ثبت نشده')}`,
    ...(item.description ? [String(item.description)] : [])
  ]
}

export default function Messenger({ user, data }: { user: User; data: AppData }) {
  const [items, setItems] = useState<Message[]>([])
  const [shironItems, setShironItems] = useState<Message[]>([])
  const [assistantMode, setAssistantMode] = useState(false)
  const [text, setText] = useState('')
  const [status, setStatus] = useState('در حال اتصال...')
  const [connected, setConnected] = useState(false)
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [reply, setReply] = useState<Message | null>(null)
  const [editing, setEditing] = useState<Message | null>(null)
  const [reactions, setReactions] = useState<ReactionMap>({})
  const [unread, setUnread] = useState(0)
  const [showEmoji, setShowEmoji] = useState(false)
  const [showPoll, setShowPoll] = useState(false)
  const [pollQuestion, setPollQuestion] = useState('')
  const [pollOptions, setPollOptions] = useState(['', ''])
  const [font, setFont] = useState('inherit')
  const [glow, setGlow] = useState(true)
  const [pollVotes, setPollVotes] = useState<VoteMap>({})
  const [notifications, setNotifications] = useState(false)
  const [showTools, setShowTools] = useState(false)
  const [shironBusy, setShironBusy] = useState(false)
  const [shironStatus, setShironStatus] = useState('')
  const [actionBusy, setActionBusy] = useState<string | null>(null)

  const ws = useRef<WebSocket | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryCount = useRef(0)
  const active = useRef(false)
  const autoScroll = useRef(true)
  const notificationsRef = useRef(false)

  useEffect(() => {
    notificationsRef.current = notifications
  }, [notifications])

  function setHistory(messages: Message[]) {
    const result = replayHistory(messages)
    setItems(result.items)
    setReactions(result.reactions)
    setPollVotes(result.votes)
  }

  function applyIncoming(message: Message, countUnread = true) {
    const payload = unpack(message.text)

    if (payload?.kind === 'delete') {
      setItems(old => old.filter(item => item.id !== payload.targetId))
      setReactions(old => {
        const next = { ...old }
        delete next[payload.targetId]
        return next
      })
      setPollVotes(old => {
        const next = { ...old }
        delete next[payload.targetId]
        return next
      })
      return
    }

    if (payload?.kind === 'edit') {
      setItems(old => old.map(item =>
        item.id === payload.targetId && item.senderId === message.senderId && !item.senderIsBot
          ? { ...item, text: payload.text, payload: { kind: 'message', text: payload.text } }
          : item
      ))
      return
    }

    if (payload?.kind === 'reaction') {
      setReactions(old => {
        const next = { ...old }
        const target = { ...(next[payload.targetId] || {}) }
        const users = [...(target[payload.emoji] || [])]
        target[payload.emoji] = users.includes(message.senderId)
          ? users.filter(id => id !== message.senderId)
          : [...users, message.senderId]
        next[payload.targetId] = target
        return next
      })
      return
    }

    if (payload?.kind === 'vote') {
      setPollVotes(old => ({
        ...old,
        [payload.targetId]: {
          ...(old[payload.targetId] || {}),
          [message.senderId]: payload.option
        }
      }))
      return
    }

    const visible = toVisibleMessage(message, payload)
    if (!visible) return

    setItems(old => old.some(item => item.id === visible.id) ? old : [...old, visible])

    if (countUnread && visible.senderId !== user.id) {
      if (
        notificationsRef.current &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        document.hidden
      ) {
        try {
          new Notification(`پیام جدید از ${visible.senderName}`, {
            body: visible.text.slice(0, 120),
            icon: '/icon.svg'
          })
        } catch {
          // Permission can change while the app is open.
        }
      }

      if (!autoScroll.current) {
        setUnread(value => value + 1)
      }
    }
  }

  useEffect(() => {
    active.current = true
    retryCount.current = 0
    const token = getToken()

    if (!token) {
      setStatus('نشست کاربری معتبر نیست')
      setConnected(false)
      return () => { active.current = false }
    }

    function connect() {
      if (!active.current) return
      setStatus(retryCount.current ? 'در حال اتصال مجدد...' : 'در حال اتصال...')

      const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
      const socket = new WebSocket(
        `${scheme}://${location.host}/ws?token=${encodeURIComponent(token)}`
      )
      ws.current = socket

      socket.onopen = () => {
        if (!active.current || ws.current !== socket) return
        retryCount.current = 0
        setConnected(true)
        setStatus('متصل · گفتگوی زنده تیم')
      }

      socket.onmessage = event => {
        if (!active.current || ws.current !== socket) return
        try {
          const incoming = JSON.parse(String(event.data)) as SocketEvent
          if (incoming.type === 'history' && Array.isArray(incoming.messages)) {
            setHistory(incoming.messages)
            return
          }
          if (incoming.type === 'message' && incoming.message?.id) {
            applyIncoming(incoming.message)
            return
          }
          if (incoming.type === 'error') setStatus(incoming.message || 'خطای پیام‌رسان')
        } catch {
          setStatus('خطا در دریافت پیام')
        }
      }

      socket.onclose = () => {
        if (!active.current || ws.current !== socket) return
        ws.current = null
        setConnected(false)
        retryCount.current += 1
        setStatus('ارتباط قطع شد · تلاش مجدد...')
        const delay = Math.min(1000 * Math.pow(2, Math.min(retryCount.current - 1, 5)), 30000)
        retryTimer.current = setTimeout(connect, delay)
      }

      socket.onerror = () => {
        if (active.current && ws.current === socket) setStatus('مشکل در اتصال؛ تلاش مجدد انجام می‌شود.')
      }
    }

    connect()
    return () => {
      active.current = false
      if (retryTimer.current) {
        clearTimeout(retryTimer.current)
        retryTimer.current = null
      }
      const socket = ws.current
      ws.current = null
      if (socket) {
        socket.onclose = null
        socket.close()
      }
      setConnected(false)
    }
  }, [user.id])

  useEffect(() => {
    let cancelled = false
    const token = getToken()

    if (!token) return () => { cancelled = true }

    void fetch(`/api/shiron/history?token=${encodeURIComponent(token)}`)
      .then(async response => {
        if (!response.ok) return null
        return await response.json() as ShironHistoryResponse
      })
      .then(result => {
        if (cancelled || !Array.isArray(result?.history)) return

        const saved = result.history.map((entry, index): Message => ({
          id: `shiron-history-${index}-${entry.createdAt}`,
          senderId: entry.role === 'assistant' ? 'shiron' : user.id,
          senderName: entry.role === 'assistant' ? 'شیرون' : user.name,
          senderRole: entry.role === 'assistant' ? 'bot' : user.role,
          text: entry.content,
          createdAt: entry.createdAt,
          senderIsBot: entry.role === 'assistant',
          privateShiron: true,
          ...(entry.action ? { pendingAction: entry.action } : {})
        }))

        setShironItems(old => {
          const seen = new Set(old.map(item => `${item.senderRole}:${item.createdAt}:${item.text}`))
          return [
            ...saved.filter(item => !seen.has(`${item.senderRole}:${item.createdAt}:${item.text}`)),
            ...old
          ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
        })
      })
      .catch(() => {
        // The assistant history can be loaded again the next time this component mounts.
      })

    return () => { cancelled = true }
  }, [user.id, user.name, user.role])

  useEffect(() => {
    if (!autoScroll.current) return

    const frame = window.requestAnimationFrame(() => {
      const container = list.current
      if (container) container.scrollTop = container.scrollHeight
    })

    return () => window.cancelAnimationFrame(frame)
  }, [items, shironItems, assistantMode])

  function sendEnvelope(payload: Envelope): boolean {
    const socket = ws.current
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setStatus('برای ارسال پیام، منتظر اتصال مجدد بمانید.')
      return false
    }

    const packed = pack(payload)
    if (packed.length > MAX_ENVELOPE_LENGTH) {
      setStatus('محتوای ارسالی بیش از حد طولانی است.')
      return false
    }

    try {
      socket.send(JSON.stringify({ type: 'message', text: packed }))
      return true
    } catch {
      setStatus('ارسال پیام انجام نشد؛ اتصال را بررسی کنید.')
      return false
    }
  }

  async function askShiron(
    question: string,
    scope: 'private' | 'group' = 'private'
  ) {
    const token = getToken()
    if (!token) {
      setShironStatus('نشست کاربری معتبر نیست.')
      return
    }

    setShironBusy(true)
    setShironStatus(scope === 'group'
      ? 'شیرون داره جواب گروه رو آماده می‌کنه...'
      : 'شیرون داره روی سؤالت فکر می‌کنه...')

    try {
      const response = await fetch(`/api/shiron/chat?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: question.slice(0, 1200), scope })
      })
      const result = await response.json() as ShironResponse

      if (!response.ok || !result.success || !result.answer?.trim()) {
        throw new Error(result.error || 'پاسخی از شیرون دریافت نشد.')
      }

      const answer = result.answer.trim().slice(0, 4500)

      if (scope === 'group') {
        const sent = sendEnvelope({
          kind: 'shiron',
          query: question.slice(0, 300),
          answer
        })
        setShironStatus(sent
          ? 'شیرون در گفتگوی گروهی پاسخ داد.'
          : 'پاسخ آماده شد، اما اتصال گروه قطع است؛ دوباره سؤال کن.')
      } else {
        const answerMessage: Message = {
          id: `shiron-answer-${crypto.randomUUID()}`,
          senderId: 'shiron',
          senderName: 'شیرون',
          senderRole: 'bot',
          text: answer,
          createdAt: new Date().toISOString(),
          senderIsBot: true,
          privateShiron: true,
          ...(result.pendingAction ? { pendingAction: result.pendingAction } : {})
        }
        setShironItems(old => [...old, answerMessage])
        setShironStatus(result.pendingAction
          ? 'پیش‌نویس آماده است؛ قبل از انتشار بررسی و تأییدش کن.'
          : 'پاسخ آماده شد؛ این گفتگو فقط برای حساب شماست.')
      }
    } catch (error) {
      setShironStatus(error instanceof Error ? error.message : 'ارتباط با شیرون برقرار نشد.')
    } finally {
      setShironBusy(false)
    }
  }

  async function clearShironHistory() {
    const token = getToken()
    if (!token) return
    if (!window.confirm('تاریخچهٔ گفتگوی خصوصی شما با شیرون پاک شود؟')) return

    try {
      const response = await fetch(`/api/shiron/history?token=${encodeURIComponent(token)}`, {
        method: 'DELETE'
      })
      if (!response.ok) throw new Error('پاک‌کردن تاریخچه انجام نشد.')
      setShironItems([])
      setShironStatus('تاریخچهٔ گفتگوی خصوصی پاک شد؛ حافظهٔ ذخیره‌شده باقی ماند.')
    } catch (error) {
      setShironStatus(error instanceof Error ? error.message : 'پاک‌کردن تاریخچه انجام نشد.')
    }
  }

  async function clearShironMemory() {
    const token = getToken()
    if (!token) return
    if (!window.confirm('حافظهٔ شخصی شیرون دربارهٔ حساب شما پاک شود؟')) return

    try {
      const response = await fetch(`/api/shiron/memory?token=${encodeURIComponent(token)}`, {
        method: 'DELETE'
      })
      const result = await response.json() as ShironResponse
      if (!response.ok || !result.success) throw new Error(result.error || 'پاک‌کردن حافظه انجام نشد.')
      setShironStatus('حافظهٔ شخصی شما پاک شد.')
    } catch (error) {
      setShironStatus(error instanceof Error ? error.message : 'پاک‌کردن حافظه انجام نشد.')
    }
  }

  async function clearShironClubMemory() {
    const token = getToken()
    if (!token || user.isOwner !== true) return
    if (!window.confirm('حافظهٔ مشترک مربی و تیم پاک شود؟ حافظهٔ شخصی بازیکنان دست‌نخورده می‌ماند.')) return

    try {
      const response = await fetch(`/api/shiron/memory?token=${encodeURIComponent(token)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'club' })
      })
      const result = await response.json() as ShironResponse
      if (!response.ok || !result.success) throw new Error(result.error || 'پاک‌کردن حافظه باشگاه انجام نشد.')
      setShironStatus('حافظهٔ مشترک مربی و تیم پاک شد.')
    } catch (error) {
      setShironStatus(error instanceof Error ? error.message : 'پاک‌کردن حافظه باشگاه انجام نشد.')
    }
  }

  async function confirmShironAction(message: Message) {
    const pending = message.pendingAction
    const token = getToken()
    if (!pending || !token || actionBusy) return

    if (pending.expiresAt <= Date.now()) {
      setShironStatus('مهلت این پیش‌نویس تمام شده؛ دوباره از شیرون بخواه.')
      setShironItems(old => old.map(item =>
        item.id === message.id ? { ...item, pendingAction: undefined } : item
      ))
      return
    }

    setActionBusy(pending.id)
    try {
      const response = await fetch(`/api/shiron/action?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionId: pending.id })
      })
      const result = await response.json() as ShironActionResponse
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'انتشار اطلاعیه انجام نشد.')
      }

      const title = result.announcement?.title || pending.title
      setShironItems(old => old.map(item =>
        item.id === message.id
          ? {
              ...item,
              pendingAction: undefined,
              text: `${item.text}\n\n✅ اطلاعیه «${title}» در XVR منتشر شد.`
            }
          : item
      ))
      setShironStatus('اطلاعیه با موفقیت در بخش اطلاعیه‌های XVR ثبت شد.')
    } catch (error) {
      setShironStatus(error instanceof Error ? error.message : 'انتشار اطلاعیه انجام نشد.')
    } finally {
      setActionBusy(null)
    }
  }


  function send(event?: FormEvent) {
    event?.preventDefault()
    const value = text.trim()
    if (!value || shironBusy) return

    const mentionsShiron = /@?شیرون/i.test(value)
    const repliesToShiron = Boolean(
      reply && (
        reply.senderIsBot ||
        reply.senderId === 'shiron' ||
        reply.senderName.trim() === 'شیرون'
      )
    )

    if (assistantMode) {
      const question = value.replace(/@?شیرون/gi, '').trim()
        || 'سلام شیرون! چه کمکی می‌تونی به من بکنی؟'

      setReply(null)
      setEditing(null)
      setShowTools(false)
      setShowPoll(false)
      setText('')
      setShowEmoji(false)

      const userQuestion: Message = {
        id: `shiron-question-${crypto.randomUUID()}`,
        senderId: user.id,
        senderName: user.name,
        senderRole: user.role,
        text: question.slice(0, 1200),
        createdAt: new Date().toISOString(),
        privateShiron: true
      }
      setShironItems(old => [...old, userQuestion])
      void askShiron(question, 'private')
      return
    }

    if (mentionsShiron || repliesToShiron) {
      if (!sendEnvelope({
        kind: 'message',
        text: value,
        replyTo: reply?.id,
        font
      })) return

      const question = (mentionsShiron
        ? value.replace(/@?شیرون/gi, '').replace(/[،,:：!؟]/g, ' ').trim()
        : value.trim())
        || 'سلام شیرون! یه سلام به بچه‌های ورجا بده و خودت رو معرفی کن.'

      setText('')
      setReply(null)
      setShowEmoji(false)
      void askShiron(question, 'group')
      return
    }

    if (!sendEnvelope({ kind: 'message', text: value, replyTo: reply?.id, font })) return

    setText('')
    setReply(null)
    setShowEmoji(false)
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send()
    }
  }

  function startEdit(message: Message) {
    if (message.senderId !== user.id || message.senderIsBot) return
    setEditing(message)
    setReply(null)
    setText(message.text)
    setFont(message.font || 'inherit')
  }

  function saveEdit() {
    if (!editing || !text.trim() || editing.senderId !== user.id) return
    if (sendEnvelope({ kind: 'edit', targetId: editing.id, text: text.trim() })) {
      setEditing(null)
      setText('')
      setFont('inherit')
    }
  }

  function cancelEdit() {
    setEditing(null)
    setText('')
    setFont('inherit')
  }

  function toggleReaction(message: Message, emoji: string) {
    sendEnvelope({ kind: 'reaction', targetId: message.id, emoji })
  }

  function deleteMessage(message: Message) {
    const allowed = message.senderId === user.id || user.isOwner === true || user.role === 'admin' || user.role === 'coach'
    if (!allowed || !window.confirm(`پیام ${message.senderName} حذف شود؟`)) return
    sendEnvelope({ kind: 'delete', targetId: message.id })
  }

  async function copyMessage(message: Message) {
    const payload = message.payload ?? unpack(message.text)
    const content = payload?.kind === 'poll'
      ? `${payload.question}\n${payload.options.map((option, index) => `${index + 1}. ${option}`).join('\n')}`
      : payload?.kind === 'widget'
        ? `${widgetHeading(payload.widgetType)}\n${message.text}\n${widgetSummary(payload.widgetType, payload.item).join('\n')}`
        : message.text
    try {
      await navigator.clipboard.writeText(content)
      setStatus('متن پیام کپی شد')
    } catch {
      setStatus('امکان کپی خودکار وجود ندارد')
    }
  }

  function goToLatest() {
    autoScroll.current = true
    setUnread(0)
    const container = list.current
    if (container) container.scrollTo({ top: container.scrollHeight, behavior: 'auto' })
  }

  function handleScroll() {
    const element = list.current
    if (!element) return
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight
    autoScroll.current = distance < 100
    if (autoScroll.current) setUnread(0)
  }

  function createPoll(event: FormEvent) {
    event.preventDefault()
    const question = pollQuestion.trim()
    const options = pollOptions.map(option => option.trim()).filter(Boolean)
    if (!question || options.length < 2) {
      setStatus('برای نظرسنجی، سؤال و دست‌کم دو گزینه لازم است.')
      return
    }
    if (sendEnvelope({ kind: 'poll', question, options: options.slice(0, 6) })) {
      setPollQuestion('')
      setPollOptions(['', ''])
      setShowPoll(false)
      setShowTools(false)
    }
  }

  function vote(poll: Message, option: number) {
    const payload = poll.payload ?? unpack(poll.text)
    if (payload?.kind !== 'poll' || option < 0 || option >= payload.options.length) return
    sendEnvelope({ kind: 'vote', targetId: poll.id, option })
  }

  function shareWidget(type: WidgetType) {
    let item: Record<string, unknown> | null = null
    if (type === 'training') {
      const today = new Date().toISOString().slice(0, 10)
      const training = [...data.trainings]
        .filter((entry: Training) => !entry.cancelled && entry.date >= today)
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))[0]
      if (training) {
        item = {
          title: training.title, date: training.date, time: training.time,
          location: training.location, notes: training.notes?.slice(0, 220)
        }
      }
    } else if (type === 'match') {
      const today = new Date().toISOString().slice(0, 10)
      const match: Match | undefined = [...data.matches]
        .filter(entry => entry.date >= today && entry.status !== 'لغوشده')
        .sort((a, b) => a.date.localeCompare(b.date))[0]
      if (match) {
        item = {
          title: `مسابقه با ${match.opponent}`, opponent: match.opponent,
          date: match.date, venue: match.venue, competition: match.competition,
          ourScore: match.ourScore, theirScore: match.theirScore
        }
      }
    } else {
      const tactic: Tactic | undefined = data.tactics[data.tactics.length - 1]
      if (tactic) {
        item = {
          title: tactic.name, name: tactic.name, formation: tactic.formation,
          description: tactic.description?.slice(0, 240)
        }
      }
    }

    if (!item) {
      setStatus(`موردی برای اشتراک ${widgetHeading(type)} ثبت نشده است.`)
      return
    }
    if (sendEnvelope({ kind: 'widget', widgetType: type, item })) setShowTools(false)
  }

  async function toggleNotifications() {
    if (notifications) {
      setNotifications(false)
      return
    }
    if (!('Notification' in window)) {
      setStatus('مرورگر این دستگاه از اعلان‌ها پشتیبانی نمی‌کند.')
      return
    }
    try {
      const permission = Notification.permission === 'default'
        ? await Notification.requestPermission()
        : Notification.permission
      if (permission === 'granted') {
        setNotifications(true)
        setStatus('اعلان پیام‌های جدید فعال شد.')
      } else {
        setStatus('اجازه اعلان در تنظیمات مرورگر داده نشده است.')
      }
    } catch {
      setStatus('فعال‌سازی اعلان‌ها ممکن نشد.')
    }
  }

  const activeItems = assistantMode ? shironItems : items

  const filteredItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase()
    if (!query) return activeItems
    return activeItems.filter(message =>
      message.text.toLocaleLowerCase().includes(query) ||
      message.senderName.toLocaleLowerCase().includes(query)
    )
  }, [activeItems, search])

  const messageIndex = useMemo(
    () => new Map(activeItems.map(item => [item.id, item])),
    [activeItems]
  )
  const messageById = (id?: string) => id ? messageIndex.get(id) : undefined

  return (
    <div className={`messenger-shell xvr-advanced ${glow ? 'xvr-messenger-glow' : ''}`}>
      <div className="messenger-top">
        <div className="messenger-avatar">{assistantMode ? 'ش' : 'V'}</div>
        <div className="messenger-heading">
          <b>{assistantMode ? 'گفتگوی خصوصی با شیرون' : 'گفتگوی عمومی ورجا'}</b>
          <small>{assistantMode ? `${shironItems.length} پیام خصوصی · دستیار باشگاه` : `${items.length} پیام · ${status}`}</small>
        </div>
        {!assistantMode && <i className={connected ? 'online-dot' : 'offline-dot'} title={connected ? 'متصل' : 'قطع ارتباط'} />}
        <button
          type="button"
          className="xvr-ai-switch"
          onClick={() => {
            setAssistantMode(value => !value)
            setReply(null)
            setEditing(null)
            setText('')
            setShowPoll(false)
            setShowTools(false)
          }}
          title={assistantMode ? 'بازگشت به گفتگوی عمومی تیم' : 'رفتن به گفتگوی خصوصی با شیرون'}
        >{assistantMode ? '⚽ گفتگوی تیم' : '🤖 شیرون'}</button>
        {assistantMode && <>
          <button type="button" className="xvr-tool" onClick={() => void clearShironHistory()} title="پاک‌کردن تاریخچه شیرون">🗑</button>
          <button type="button" className="xvr-tool" onClick={() => void clearShironMemory()} title="پاک‌کردن حافظه شخصی شیرون">🧠</button>
          {user.isOwner === true && <button type="button" className="xvr-tool" onClick={() => void clearShironClubMemory()} title="پاک‌کردن حافظه مشترک باشگاه">🏟</button>}
        </>}
        <button type="button" className="xvr-tool" onClick={() => setSearchOpen(value => !value)} title="جست‌وجوی پیام">🔎</button>
        <button type="button" className="xvr-tool" onClick={() => setGlow(value => !value)} title="تغییر جلوه">✨</button>
        <button type="button" className="xvr-tool" onClick={() => void toggleNotifications()} title="اعلان‌ها">{notifications ? '🔔' : '🔕'}</button>
      </div>

      {assistantMode && (
        <div className="shiron-private-note">
          <span>🔒</span>
          <span>گفتگوی خصوصی شماست؛ سؤال و جواب‌ها در گفتگوی عمومی تیم منتشر نمی‌شوند.</span>
        </div>
      )}

      {searchOpen && (
        <div className="xvr-search">
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="جست‌وجو در پیام‌ها و نام بازیکنان..." />
          <button type="button" onClick={() => { setSearch(''); setSearchOpen(false) }}>✕</button>
        </div>
      )}

      {shironStatus && (
        <div className="xvr-compose-context" role="status">
          <div><b>{shironBusy ? 'شیرون' : 'وضعیت شیرون'}</b><small>{shironStatus}</small></div>
          <button type="button" onClick={() => setShironStatus('')}>✕</button>
        </div>
      )}

      <div className="message-list" ref={list} onScroll={handleScroll}>
        {filteredItems.map(message => {
          const payload = message.payload ?? unpack(message.text)
          const own = message.senderId === user.id && !message.senderIsBot
          const canDelete = message.senderId === user.id || user.isOwner === true || user.role === 'admin' || user.role === 'coach'
          const replyMessage = messageById(message.replyTo)
          const messageReactions = reactions[message.id] || {}
          const isPoll = payload?.kind === 'poll'
          const isWidget = payload?.kind === 'widget'
          const currentVote = pollVotes[message.id]?.[user.id]
          const totalVotes = Object.keys(pollVotes[message.id] || {}).length

          return (
            <article className={`message-bubble ${own ? 'mine' : ''} ${message.senderIsBot ? 'shiron-message' : ''}`} key={message.id}>
              <div className="xvr-message-author">
                <b>{message.senderName}</b>
                {own && <span>شما</span>}
                {message.senderIsBot && <span>دستیار هوشمند</span>}
              </div>

              {replyMessage && (
                <div className="xvr-reply-preview"><b>{replyMessage.senderName}</b><span>{replyMessage.text}</span></div>
              )}

              {isPoll && payload.kind === 'poll' ? (
                <div className="xvr-poll-card">
                  <b>📊 نظرسنجی</b>
                  <p>{payload.question}</p>
                  <div className="xvr-poll-options">
                    {payload.options.map((option, index) => {
                      const count = Object.values(pollVotes[message.id] || {}).filter(value => value === index).length
                      const percentage = totalVotes ? Math.round(count / totalVotes * 100) : 0
                      return (
                        <button type="button" key={`${message.id}-${index}`} className={currentVote === index ? 'selected' : ''} onClick={() => vote(message, index)} disabled={!connected}>
                          <span>{option}</span>
                          <span>{count.toLocaleString('fa-IR')} · {percentage.toLocaleString('fa-IR')}٪</span>
                          <i style={{ width: `${percentage}%` }} />
                        </button>
                      )
                    })}
                  </div>
                  <small>{totalVotes.toLocaleString('fa-IR')} رأی · برای تغییر رأی گزینه دیگری را انتخاب کنید.</small>
                </div>
              ) : isWidget && payload.kind === 'widget' ? (
                <div className="xvr-shared-widget">
                  <b>{widgetHeading(payload.widgetType)}</b>
                  <strong>{String(payload.item.title ?? payload.item.name ?? message.text)}</strong>
                  {widgetSummary(payload.widgetType, payload.item).map((line, index) => <span key={`${message.id}-widget-${index}`}>{line}</span>)}
                </div>
              ) : message.senderIsBot ? (
                <ShironRichText text={message.text} />
              ) : (
                <p style={{ fontFamily: message.font && message.font !== 'inherit' ? message.font : undefined }}>{message.text}</p>
              )}

              <div className="xvr-message-footer">
                <time>{formatDate(message.createdAt)}</time>
                {message.privateShiron
                  ? <span className="xvr-edited">گفتگوی خصوصی</span>
                  : own && <span className="xvr-edited">پیام شما</span>}
              </div>

              {message.pendingAction && (
                <div className="shiron-action-card">
                  <div className="shiron-action-card-head">
                    <b>📢 پیش‌نویس اطلاعیه برای انتشار</b>
                    <span>نیازمند تأیید مربی</span>
                  </div>
                  <strong>{message.pendingAction.title}</strong>
                  <p>{message.pendingAction.body}</p>
                  <small>این پیش‌نویس تا ۵ دقیقه اعتبار دارد. هنوز در اطلاعیه‌های باشگاه ثبت نشده است.</small>
                  <button
                    type="button"
                    className="shiron-action-confirm"
                    onClick={() => void confirmShironAction(message)}
                    disabled={actionBusy !== null || message.pendingAction.expiresAt <= Date.now()}
                  >
                    {actionBusy === message.pendingAction.id ? 'در حال انتشار...' : 'تأیید و انتشار در اطلاعیه‌ها'}
                  </button>
                </div>
              )}

              {message.privateShiron ? (
                <div className="xvr-message-actions shiron-private-actions">
                  <button type="button" onClick={() => void copyMessage(message)}>کپی متن</button>
                </div>
              ) : (
                <div className="xvr-message-actions">
                  <button type="button" onClick={() => { setReply(message); setEditing(null); setText('') }}>↩ پاسخ</button>
                  <button type="button" onClick={() => void copyMessage(message)}>کپی</button>
                  {own && !isPoll && !isWidget && !message.senderIsBot && <button type="button" onClick={() => startEdit(message)}>ویرایش</button>}
                  {canDelete && <button type="button" onClick={() => deleteMessage(message)}>حذف</button>}
                  <div className="xvr-reaction-picker">
                    {EMOJIS.map(emoji => <button type="button" key={emoji} title={`واکنش ${emoji}`} onClick={() => toggleReaction(message, emoji)}>{emoji}</button>)}
                  </div>
                </div>
              )}

              {!message.privateShiron && Object.entries(messageReactions).some(([, users]) => users.length > 0) && (
                <div className="xvr-reactions">
                  {Object.entries(messageReactions).map(([emoji, users]) => users.length > 0 ? (
                    <button type="button" key={emoji} className={users.includes(user.id) ? 'selected' : ''} onClick={() => toggleReaction(message, emoji)}>
                      {emoji} {users.length.toLocaleString('fa-IR')}
                    </button>
                  ) : null)}
                </div>
              )}
            </article>
          )
        })}

        {!filteredItems.length && <div className="empty">{search ? 'پیامی با این عبارت پیدا نشد.' : assistantMode ? 'سلام! من شیرونم؛ دستیار باشگاه ورژا. هر سؤالی درباره فوتسال، تمرین، تاکتیک یا اطلاعات ثبت‌شده باشگاه داری بپرس. ⚽' : 'هنوز پیامی ارسال نشده؛ اولین پیام را شما شروع کنید.'}</div>}
        <div ref={end} />
      </div>

      {unread > 0 && <button type="button" className="xvr-unread" onClick={goToLatest}>{unread.toLocaleString('fa-IR')} پیام جدید ↓</button>}

      {!assistantMode && showTools && (
        <div className="xvr-compose-emojis xvr-messenger-tools">
          <button type="button" onClick={() => { setShowPoll(value => !value); setShowEmoji(false) }}>📊 ساخت نظرسنجی</button>
          <button type="button" onClick={() => shareWidget('training')}>اشتراک تمرین بعدی</button>
          <button type="button" onClick={() => shareWidget('match')}>اشتراک مسابقه</button>
          <button type="button" onClick={() => shareWidget('tactic')}>اشتراک آخرین تاکتیک</button>
        </div>
      )}

      {!assistantMode && showPoll && (
        <form className="xvr-compose-context xvr-poll-builder" onSubmit={createPoll}>
          <div className="xvr-poll-builder-fields">
            <b>ساخت نظرسنجی تیمی</b>
            <input value={pollQuestion} onChange={event => setPollQuestion(event.target.value)} maxLength={200} placeholder="سؤال نظرسنجی..." />
            {pollOptions.map((option, index) => (
              <div className="xvr-poll-option-input" key={index}>
                <input value={option} onChange={event => setPollOptions(old => old.map((item, i) => i === index ? event.target.value : item))} maxLength={80} placeholder={`گزینه ${index + 1}`} />
                {pollOptions.length > 2 && <button type="button" onClick={() => setPollOptions(old => old.filter((_, i) => i !== index))}>حذف</button>}
              </div>
            ))}
            {pollOptions.length < 6 && <button type="button" onClick={() => setPollOptions(old => [...old, ''])}>+ افزودن گزینه</button>}
            <div className="xvr-poll-builder-actions">
              <button type="submit" disabled={!connected}>انتشار نظرسنجی</button>
              <button type="button" onClick={() => setShowPoll(false)}>انصراف</button>
            </div>
          </div>
        </form>
      )}

      {!assistantMode && (reply || editing) && (
        <div className="xvr-compose-context">
          <div><b>{editing ? 'ویرایش پیام' : `پاسخ به ${reply?.senderName}`}</b><small>{editing ? editing.text : reply?.text}</small></div>
          <button type="button" onClick={editing ? cancelEdit : () => setReply(null)}>✕</button>
        </div>
      )}

      {showEmoji && (
        <div className="xvr-compose-emojis">
          {EMOJIS.map(emoji => <button type="button" key={emoji} onClick={() => { setText(value => value + emoji); setShowEmoji(false) }}>{emoji}</button>)}
        </div>
      )}

      <form className={`message-compose xvr-compose ${assistantMode ? 'shiron-compose' : ''}`} onSubmit={editing ? event => { event.preventDefault(); saveEdit() } : send}>
        <button type="button" className="xvr-tool" onClick={() => setShowEmoji(value => !value)} title="ایموجی">😊</button>
        {!assistantMode && <button type="button" className="xvr-tool" onClick={() => setShowTools(value => !value)} title="ابزارهای گفتگو">＋</button>}
        {!assistantMode && <select aria-label="فونت پیام" value={font} onChange={event => setFont(event.target.value)} disabled={Boolean(editing) || assistantMode}>
          {FONTS.map(value => <option key={value} value={value}>{value === 'inherit' ? 'فونت پیش‌فرض' : value}</option>)}
        </select>}
        <textarea
          value={text}
          onChange={event => setText(event.target.value)}
          onKeyDown={handleKey}
          maxLength={1200}
          rows={1}
          placeholder={editing
            ? 'متن ویرایش‌شده را بنویسید...'
            : assistantMode
              ? 'از شیرون بپرس... (این گفتگو خصوصی است)'
              : connected
                ? 'پیام خود را بنویسید... برای صدا زدن شیرون نامش را بیاورید یا به پیامش پاسخ دهید.'
                : 'در حال اتصال مجدد؛ می‌توانید تایپ کنید...'}
        />
        <button type="submit" className="btn primary" disabled={(!assistantMode && !connected) || !text.trim() || shironBusy}>
          {editing ? 'ثبت' : shironBusy ? '...' : 'ارسال ↗'}
        </button>
      </form>
    </div>
  )
}
