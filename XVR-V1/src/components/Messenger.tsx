
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import type { User, AppData } from '../types'
import { getToken } from '../services/storage'

type Message = {
  id: string
  senderId: string
  senderName: string
  senderRole: string
  text: string
  createdAt: string
  replyTo?: string
  font?: string
}

type Envelope =
  | { kind: 'message'; text: string; replyTo?: string; font?: string }
  | { kind: 'edit'; targetId: string; text: string }
  | { kind: 'reaction'; targetId: string; emoji: string }
  | { kind: 'delete'; targetId: string }
  | { kind: 'poll'; question: string; options: string[] }
  | { kind: 'vote'; targetId: string; option: number }
  | { kind: 'widget'; widgetType: 'training' | 'match' | 'tactic'; item: Record<string, unknown> }
  | { kind: 'shiron'; query: string; answer: string }

type ReactionMap = Record<string, Record<string, string[]>>
type VoteMap = Record<string, Record<string, number>>

type SocketEvent =
  | { type: 'history'; messages: Message[] }
  | { type: 'message'; message: Message }
  | { type: 'data_updated'; revision: number }
  | { type: 'error'; message: string }

const PREFIX = '\u2063XVR1:'
const EMOJIS = ['👍', '❤️', '😂', '🔥', '⚽', '👏']
const FONTS = ['inherit', 'Tahoma', 'Arial', 'serif', 'monospace']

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

  return date.toLocaleString('fa-IR', {
    dateStyle: 'short',
    timeStyle: 'short'
  })
}

function replayHistory(messages: Message[]) {
  const visible: Message[] = []
  const reactions: ReactionMap = {}
  const votes: VoteMap = {}

  for (const message of messages) {
    const payload = unpack(message.text)

    if (!payload) {
      if (!visible.some(item => item.id === message.id)) visible.push(message)
      continue
    }

    if (payload.kind === 'delete') {
      const index = visible.findIndex(item => item.id === payload.targetId)
      if (index >= 0) visible.splice(index, 1)
      continue
    }

    if (payload.kind === 'edit') {
      const target = visible.find(item => item.id === payload.targetId)
      if (target && target.senderId === message.senderId) {
        target.text = payload.text
      }
      continue
    }

    if (payload.kind === 'reaction') {
      const target = reactions[payload.targetId] ??= {}
      const users = target[payload.emoji] ??= []

      if (users.includes(message.senderId)) {
        target[payload.emoji] = users.filter(id => id !== message.senderId)
      } else {
        target[payload.emoji] = [...users, message.senderId]
      }
      continue
    }

    if (payload.kind === 'vote') {
      const target = votes[payload.targetId] ??= {}
      target[message.senderId] = payload.option
      continue
    }

    let item: Message

    if (payload.kind === 'message') {
      item = {
        ...message,
        text: payload.text,
        replyTo: payload.replyTo,
        font: payload.font
      }
    } else if (payload.kind === 'shiron') {
      item = {
        ...message,
        senderId: 'shiron',
        senderName: 'شیرون',
        senderRole: 'bot',
        text: payload.answer
      }
    } else {
      item = message
    }

    if (!visible.some(existing => existing.id === item.id)) {
      visible.push(item)
    }
  }

  return { items: visible, reactions, votes }
}

export default function Messenger({
  user,
  data
}: {
  user: User
  data: AppData
}) {
  const [items, setItems] = useState<Message[]>([])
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

  const ws = useRef<WebSocket | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryCount = useRef(0)
  const active = useRef(false)
  const autoScroll = useRef(true)
  const historyLoaded = useRef(false)

  function setHistory(messages: Message[]) {
    const result = replayHistory(messages)
    setItems(result.items)
    setReactions(result.reactions)
    setPollVotes(result.votes)
    historyLoaded.current = true
  }

  function applyIncoming(message: Message, countUnread = true) {
    const payload = unpack(message.text)

    if (payload?.kind === 'delete') {
      setItems(old => old.filter(item => item.id !== payload.targetId))
      return
    }

    if (payload?.kind === 'edit') {
      setItems(old => old.map(item =>
        item.id === payload.targetId && item.senderId === message.senderId
          ? { ...item, text: payload.text }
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

    let visible: Message

    if (payload?.kind === 'message') {
      visible = {
        ...message,
        text: payload.text,
        replyTo: payload.replyTo,
        font: payload.font
      }
    } else if (payload?.kind === 'shiron') {
      visible = {
        ...message,
        senderId: 'shiron',
        senderName: 'شیرون',
        senderRole: 'bot',
        text: payload.answer
      }
    } else {
      visible = message
    }

    setItems(old => {
      if (old.some(item => item.id === visible.id)) return old
      return [...old, visible]
    })

    if (countUnread && visible.senderId !== user.id) {
      if (
        notifications &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        document.hidden
      ) {
        new Notification(`پیام جدید از ${visible.senderName}`, {
          body: visible.text.slice(0, 120),
          icon: '/icon.svg'
        })
      }

      if (autoScroll.current) {
        requestAnimationFrame(() =>
          end.current?.scrollIntoView({ behavior: 'smooth' })
        )
      } else {
        setUnread(value => value + 1)
      }
    }
  }

  useEffect(() => {
    active.current = true
    historyLoaded.current = false
    retryCount.current = 0

    const token = getToken()

    if (!token) {
      setStatus('نشست کاربری معتبر نیست')
      setConnected(false)
      return
    }

    function connect() {
      if (!active.current) return

      setStatus(
        retryCount.current
          ? 'در حال اتصال مجدد...'
          : 'در حال اتصال...'
      )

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
          const incoming = JSON.parse(event.data) as SocketEvent

          if (incoming.type === 'history' && Array.isArray(incoming.messages)) {
            setHistory(incoming.messages)
            return
          }

          if (incoming.type === 'message' && incoming.message?.id) {
            applyIncoming(incoming.message)
            return
          }

          if (incoming.type === 'error') {
            setStatus(incoming.message || 'خطای پیام‌رسان')
          }

          // رویداد data_updated متعلق به همگام‌سازی App است.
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

        const delay = Math.min(
          1000 * Math.pow(2, Math.min(retryCount.current - 1, 5)),
          30000
        )

        retryTimer.current = setTimeout(connect, delay)
      }

      socket.onerror = () => {
        if (active.current && ws.current === socket) {
          setStatus('مشکل در اتصال')
        }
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
    if (autoScroll.current) {
      end.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [items])

  function sendEnvelope(payload: Envelope): boolean {
    const socket = ws.current

    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setStatus('برای ارسال پیام، منتظر اتصال مجدد بمانید.')
      return false
    }

    const packed = pack(payload)

    if (packed.length > 1500) {
      setStatus('محتوای ارسالی بیش از حد طولانی است.')
      return false
    }

    socket.send(JSON.stringify({
      type: 'message',
      text: packed
    }))

    return true
  }

  function answerShiron(query: string): string {
    const q = query.toLocaleLowerCase('fa-IR')

    const coachMessages = items
      .filter(message =>
        message.senderRole === 'coach' &&
        !unpack(message.text)
      )
      .slice(-1)

    const today = new Date().toISOString().slice(0, 10)

    const nextTraining = [...data.trainings]
      .filter(training => training.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))[0]

    const nextMatch = [...data.matches]
      .filter(match => match.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date))[0]

    if (/آخرین پیام.*مربی|مربی.*چی گفت|پیام.*نصرتی/.test(q)) {
      return coachMessages[0]
        ? `آخرین پیام ثبت‌شده از ${coachMessages[0].senderName}: «${coachMessages[0].text}»`
        : 'هنوز پیام قابل‌نمایشی از سرمربی در تاریخچه گفتگو پیدا نکردم.'
    }

    if (/تمرین|جلسه بعدی/.test(q)) {
      return nextTraining
        ? `برنامه تمرین بعدی ورجا:\n${nextTraining.title}\nتاریخ: ${nextTraining.date} · ساعت: ${nextTraining.time}\nمکان: ${nextTraining.location}${nextTraining.notes ? `\nتوضیحات: ${nextTraining.notes}` : ''}`
        : 'در حال حاضر تمرین آینده‌ای در برنامه ثبت نشده است.'
    }

    if (/مسابقه|بازی بعدی/.test(q)) {
      return nextMatch
        ? `مسابقه بعدی ورجا با ${nextMatch.opponent}\nتاریخ: ${nextMatch.date}\nمکان: ${nextMatch.venue || 'ثبت نشده'}\nرقابت: ${nextMatch.competition || 'ثبت نشده'}`
        : 'مسابقه آینده‌ای در برنامه ثبت نشده است.'
    }

    if (/تاکتیک|آرایش/.test(q)) {
      return data.tactics.length
        ? 'تاکتیک‌های ثبت‌شده:\n' + data.tactics.map(t =>
            `• ${t.name} (${t.formation || 'بدون آرایش'})${t.description ? ` — ${t.description}` : ''}`
          ).join('\n')
        : 'هنوز تاکتیکی در سامانه ثبت نشده است.'
    }

    if (/بازیکن|ترکیب|اعضا/.test(q)) {
      return `فهرست ورجا (${data.players.length} بازیکن):\n` +
        data.players.map((player, index) =>
          `${index + 1}. ${player.name} · ${player.position} · شماره ${player.jersey}`
        ).join('\n')
    }

    if (/سرمربی|مربی/.test(q)) {
      return 'سرمربی تیم ورجا آقای نصرتی هستند.'
    }

    return `من شیرون، دستیار اطلاعاتی ورجا هستم. بر اساس داده‌های فعلی باشگاه، ${data.players.length} بازیکن، ${data.trainings.length} تمرین، ${data.matches.length} مسابقه و ${data.tactics.length} تاکتیک در سامانه ثبت شده است. برای پاسخ دقیق‌تر، درباره تمرین بعدی، مسابقه، تاکتیک‌ها، بازیکنان یا آخرین پیام مربی از من بپرس.`
  }

  function send(event?: FormEvent) {
    event?.preventDefault()

    const value = text.trim()
    if (!value) return

    const sent = sendEnvelope({
      kind: 'message',
      text: value,
      replyTo: reply?.id,
      font
    })

    if (!sent) return

    if (/شیرون/i.test(value)) {
      const question = value
        .replace(/@?شیرون/gi, '')
        .replace(/[،,:：]/g, ' ')
        .trim() || 'درباره باشگاه ورجا چه می‌دانی؟'

      sendEnvelope({
        kind: 'shiron',
        query: question,
        answer: answerShiron(question)
      })
    }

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
    if (message.senderId !== user.id) return

    setEditing(message)
    setReply(null)
    setText(message.text)
  }

  function saveEdit() {
    if (!editing || !text.trim()) return

    if (editing.senderId
