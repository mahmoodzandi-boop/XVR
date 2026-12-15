
import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import type { User } from '../types'
import { getToken } from '../services/storage'

type Message = {
  id: string
  senderId: string
  senderName: string
  senderRole: string
  text: string
  createdAt: string
  replyTo?: string
}

type Envelope =
  | { kind: 'message'; text: string; replyTo?: string }
  | { kind: 'edit'; targetId: string; text: string }
  | { kind: 'reaction'; targetId: string; emoji: string }

type ReactionMap = Record<string, Record<string, string[]>>

type MessagesResponse = {
  messages?: Message[]
}

const PREFIX = '\u2063XVR1:'
const EMOJIS = ['👍', '❤️', '😂', '🔥', '⚽', '👏']

function pack(data: Envelope) {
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

function formatDate(value: string) {
  return new Date(value).toLocaleString('fa-IR', {
    dateStyle: 'short',
    timeStyle: 'short'
  })
}

export default function Messenger({ user }: { user: User }) {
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

  const ws = useRef<WebSocket | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryCount = useRef(0)
  const active = useRef(true)
  const autoScroll = useRef(true)

  function applyIncoming(message: Message, countUnread = false) {
    const data = unpack(message.text)

    if (data?.kind === 'edit') {
      setItems(old =>
        old.map(item =>
          item.id === data.targetId && item.senderId === message.senderId
            ? { ...item, text: data.text }
            : item
        )
      )
      return
    }

    if (data?.kind === 'reaction') {
      setReactions(old => {
        const next = { ...old }
        const target = { ...(next[data.targetId] || {}) }
        const users = [...(target[data.emoji] || [])]

        if (users.includes(message.senderId)) {
          target[data.emoji] = users.filter(id => id !== message.senderId)
        } else {
          target[data.emoji] = [...users, message.senderId]
        }

        next[data.targetId] = target
        return next
      })
      return
    }

    const visible: Message = data?.kind === 'message'
      ? { ...message, text: data.text, replyTo: data.replyTo }
      : message

    setItems(old =>
      old.some(item => item.id === visible.id)
        ? old
        : [...old, visible]
    )

    if (countUnread && visible.senderId !== user.id) {
      if (autoScroll.current) {
        requestAnimationFrame(() =>
          end.current?.scrollIntoView({ behavior: 'smooth' })
        )
      } else {
        setUnread(value => value + 1)
      }
    }
  }

  function applyHistory(messages: Message[]) {
    setItems([])
    setReactions({})

    messages.forEach(message => {
      const data = unpack(message.text)

      if (data?.kind === 'edit') {
        setItems(old =>
          old.map(item =>
            item.id === data.targetId && item.senderId === message.senderId
              ? { ...item, text: data.text }
              : item
          )
        )
      } else if (data?.kind === 'reaction') {
        setReactions(old => {
          const next = { ...old }
          const target = { ...(next[data.targetId] || {}) }
          const users = [...(target[data.emoji] || [])]

          if (users.includes(message.senderId)) {
            target[data.emoji] = users.filter(id => id !== message.senderId)
          } else {
            target[data.emoji] = [...users, message.senderId]
          }

          next[data.targetId] = target
          return next
        })
      } else {
        const visible: Message = data?.kind === 'message'
          ? { ...message, text: data.text, replyTo: data.replyTo }
          : message

        setItems(old => [...old, visible])
      }
    })
  }

  useEffect(() => {
    active.current = true
    const token = getToken()

    fetch(`/api/messages?token=${encodeURIComponent(token)}`)
      .then(async response => {
        if (!response.ok) throw new Error('History unavailable')
        return await response.json() as MessagesResponse
      })
      .then(data => {
        if (active.current && Array.isArray(data.messages)) {
          applyHistory(data.messages)
        }
      })
      .catch(() => {
        if (active.current) setStatus('تاریخچه پیام‌ها در دسترس نیست')
      })

    function connect() {
      if (!active.current) return

      setStatus(retryCount.current
        ? 'در حال اتصال مجدد...'
        : 'در حال اتصال...'
      )

      const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
      const socket = new WebSocket(
        `${scheme}://${location.host}/ws?token=${encodeURIComponent(token)}`
      )

      ws.current = socket

      socket.onopen = () => {
        if (!active.current) return

        retryCount.current = 0
        setConnected(true)
        setStatus('متصل · گفتگوی زنده تیم')
      }

      socket.onmessage = event => {
        try {
          const data = JSON.parse(event.data)

          if (data.type === 'history' && Array.isArray(data.messages)) {
            applyHistory(data.messages)
          }

          if (data.type === 'message' && data.message?.id) {
            applyIncoming(data.message, true)
          }
        } catch {
          setStatus('خطا در دریافت پیام')
        }
      }

      socket.onclose = () => {
        if (!active.current) return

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
        if (active.current) setStatus('مشکل در اتصال')
      }
    }

    connect()

    return () => {
      active.current = false

      if (retryTimer.current) clearTimeout(retryTimer.current)

      const socket = ws.current
      ws.current = null

      if (socket) {
        socket.onclose = null
        socket.close()
      }
    }
  }, [])

  useEffect(() => {
    if (autoScroll.current) {
      end.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [items])

  function sendEnvelope(data: Envelope) {
    const socket = ws.current

    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setStatus('برای ارسال پیام، منتظر اتصال مجدد بمانید.')
      return false
    }

    const payload = pack(data)

    if (payload.length > 1500) {
      setStatus('متن پیام بیش از حد طولانی است.')
      return false
    }

    socket.send(JSON.stringify({
      type: 'message',
      text: payload
    }))

    return true
  }

  function send(e?: FormEvent) {
    e?.preventDefault()

    const value = text.trim()
    if (!value) return

    if (sendEnvelope({
      kind: 'message',
      text: value,
      replyTo: reply?.id
    })) {
      setText('')
      setReply(null)
      setShowEmoji(false)
    }
  }

  function handleKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  function startEdit(message: Message) {
    setEditing(message)
    setReply(null)
    setText(message.text)
  }

  function saveEdit() {
    if (!editing || !text.trim()) return

    if (sendEnvelope({
      kind: 'edit',
      targetId: editing.id,
      text: text.trim()
    })) {
      setEditing(null)
      setText('')
    }
  }

  function cancelEdit() {
    setEditing(null)
    setText('')
  }

  function toggleReaction(message: Message, emoji: string) {
    sendEnvelope({
      kind: 'reaction',
      targetId: message.id,
      emoji
    })
  }

  async function copyMessage(message: Message) {
    try {
      await navigator.clipboard.writeText(message.text)
      setStatus('متن پیام کپی شد')
    } catch {
      setStatus('امکان کپی خودکار وجود ندارد')
    }
  }

  function goToLatest() {
    autoScroll.current = true
    setUnread(0)
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }

  function handleScroll() {
    const element = list.current
    if (!element) return

    const distance =
      element.scrollHeight - element.scrollTop - element.clientHeight

    autoScroll.current = distance < 100

    if (autoScroll.current) setUnread(0)
  }

  const filteredItems = items.filter(message => {
    const query = search.trim().toLocaleLowerCase()
    return !query ||
      message.text.toLocaleLowerCase().includes(query) ||
      message.senderName.toLocaleLowerCase().includes(query)
  })

  const messageById = (id?: string) =>
    items.find(item => item.id === id)

  return (
    <div className="messenger-shell xvr-advanced">
      <div className="messenger-top">
        <div className="messenger-avatar">V</div>

        <div className="messenger-heading">
          <b>گفتگوی عمومی ورجا</b>
          <small>{items.length} پیام · {status}</small>
        </div>

        <i className={connected ? 'online-dot' : 'offline-dot'} />

        <button
          type="button"
          className="xvr-tool"
          onClick={() => setSearchOpen(value => !value)}
          title="جست‌وجوی پیام"
        >
          🔎
        </button>
      </div>

      {searchOpen && (
        <div className="xvr-search">
          <input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="جست‌وجو در پیام‌ها و نام بازیکنان..."
          />
          <button type="button" onClick={() => {
            setSearch('')
            setSearchOpen(false)
          }}>
            ✕
          </button>
        </div>
      )}

      <div className="message-list" ref={list} onScroll={handleScroll}>
        {filteredItems.map(message => {
          const own = message.senderId === user.id
          const replyMessage = messageById(message.replyTo)
          const messageReactions = reactions[message.id] || {}

          return (
            <article
              className={`message-bubble ${own ? 'mine' : ''}`}
              key={message.id}
            >
              <div className="xvr-message-author">
                <b>{message.senderName}</b>
                {own && <span>شما</span>}
              </div>

              {replyMessage && (
                <div className="xvr-reply-preview">
                  <b>{replyMessage.senderName}</b>
                  <span>{replyMessage.text}</span>
                </div>
              )}

              <p>{message.text}</p>

              <div className="xvr-message-footer">
                <time>{formatDate(message.createdAt)}</time>
                {own && <span className="xvr-edited">پیام شما</span>}
              </div>

              <div className="xvr-message-actions">
                <button type="button" onClick={() => {
                  setReply(message)
                  setEditing(null)
                }}>
                  ↩ پاسخ
                </button>

                <button type="button" onClick={() => copyMessage(message)}>
                  کپی
                </button>

                {own && (
                  <button type="button" onClick={() => startEdit(message)}>
                    ویرایش
                  </button>
                )}

                <div className="xvr-reaction-picker">
                  {EMOJIS.map(emoji => (
                    <button
                      type="button"
                      key={emoji}
                      title={`واکنش ${emoji}`}
                      onClick={() => toggleReaction(message, emoji)}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </div>

              {Object.entries(messageReactions).some(
                ([, users]) => users.length > 0
              ) && (
                <div className="xvr-reactions">
                  {Object.entries(messageReactions).map(([emoji, users]) =>
                    users.length > 0 ? (
                      <button
                        type="button"
                        key={emoji}
                        className={users.includes(user.id) ? 'selected' : ''}
                        onClick={() => toggleReaction(message, emoji)}
                      >
                        {emoji} {users.length}
                      </button>
                    ) : null
                  )}
                </div>
              )}
            </article>
          )
        })}

        {!filteredItems.length && (
          <div className="empty">
            {search
              ? 'پیامی با این عبارت پیدا نشد.'
              : 'هنوز پیامی ارسال نشده؛ اولین پیام را شما شروع کنید.'}
          </div>
        )}

        <div ref={end} />
      </div>

      {unread > 0 && (
        <button
          type="button"
          className="xvr-unread"
          onClick={goToLatest}
        >
          {unread} پیام جدید ↓
        </button>
      )}

      {(reply || editing) && (
        <div className="xvr-compose-context">
          <div>
            <b>{editing ? 'ویرایش پیام' : `پاسخ به ${reply?.senderName}`}</b>
            <small>{editing ? editing.text : reply?.text}</small>
          </div>

          <button
            type="button"
            onClick={editing ? cancelEdit : () => setReply(null)}
          >
            ✕
          </button>
        </div>
      )}

      {showEmoji && (
        <div className="xvr-compose-emojis">
          {EMOJIS.map(emoji => (
            <button
              type="button"
              key={emoji}
              onClick={() => {
                setText(value => value + emoji)
                setShowEmoji(false)
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      <form
        className="message-compose xvr-compose"
        onSubmit={editing ? e => {
          e.preventDefault()
          saveEdit()
        } : send}
      >
        <button
          type="button"
          className="xvr-tool"
          onClick={() => setShowEmoji(value => !value)}
          title="ایموجی"
        >
          😊
        </button>

        <textarea
          value={text}
          onChange={event => setText(event.target.value)}
          onKeyDown={handleKey}
          maxLength={editing ? 1100 : 1100}
          rows={1}
          placeholder={
            editing
              ? 'متن ویرایش‌شده را بنویسید...'
              : connected
                ? 'پیام خود را بنویسید...'
                : 'در حال اتصال مجدد؛ می‌توانید تایپ کنید...'
          }
        />

        <button
          type="submit"
          className="btn primary"
          disabled={!connected || !text.trim()}
        >
          {editing ? 'ثبت' : 'ارسال ↗'}
        </button>
      </form>
    </div>
  )
}
