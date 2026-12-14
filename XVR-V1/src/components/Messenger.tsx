
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { User } from '../types'
import { getToken } from '../services/storage'

type Message = {
  id: string
  senderId: string
  senderName: string
  senderRole: string
  text: string
  createdAt: string
}

type MessagesResponse = {
  messages?: Message[]
}

export default function Messenger({ user }: { user: User }) {
  const [items, setItems] = useState<Message[]>([])
  const [text, setText] = useState('')
  const [status, setStatus] = useState('در حال اتصال به پیام‌رسان')
  const [connected, setConnected] = useState(false)

  const ws = useRef<WebSocket | null>(null)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    const token = getToken()

    fetch(`/api/messages?token=${encodeURIComponent(token)}`)
      .then(async r => {
        if (!r.ok) throw new Error('دریافت پیام‌ها ناموفق بود')
        return await r.json() as MessagesResponse
      })
      .then(d => {
        if (active && Array.isArray(d.messages)) {
          setItems(d.messages)
        }
      })
      .catch(() => {})

    const scheme = location.protocol === 'https:' ? 'wss' : 'ws'
    const socket = new WebSocket(
      `${scheme}://${location.host}/ws?token=${encodeURIComponent(token)}`
    )

    ws.current = socket

    socket.onopen = () => {
      if (active) {
        setConnected(true)
        setStatus('متصل · گفتگوی زنده تیم')
      }
    }

    socket.onclose = () => {
      if (active) {
        setConnected(false)
        setStatus('اتصال قطع شد؛ صفحه را تازه‌سازی کنید.')
      }
    }

    socket.onerror = () => {
      if (active) setStatus('خطا در اتصال به پیام‌رسان')
    }

    socket.onmessage = e => {
      try {
        const d = JSON.parse(e.data)

        if (d.type === 'history' && Array.isArray(d.messages)) {
          setItems(d.messages)
        }

        if (d.type === 'message' && d.message?.id) {
          setItems(old =>
            old.some(x => x.id === d.message.id)
              ? old
              : [...old, d.message as Message]
          )
        }
      } catch {}
    }

    return () => {
      active = false
      socket.close()
    }
  }, [])

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' })
  }, [items])

  function send(e: FormEvent) {
    e.preventDefault()

    const value = text.trim()

    if (!value || ws.current?.readyState !== WebSocket.OPEN) return

    ws.current.send(JSON.stringify({
      type: 'message',
      text: value
    }))

    setText('')
  }

  return (
    <div className="messenger-shell">
      <div className="messenger-top">
        <div className="messenger-avatar">V</div>
        <div>
          <b>گفتگوی عمومی ورجا</b>
          <small>{items.length} پیام اخیر · ورود با نام واقعی</small>
        </div>
        <i className={connected ? 'online-dot' : 'offline-dot'} />
      </div>

      <div className="message-list">
        {items.map(m => (
          <article
            className={`message-bubble ${m.senderId === user.id ? 'mine' : ''}`}
            key={m.id}
          >
            <b>{m.senderName}</b>
            <p>{m.text}</p>
            <time>
              {new Date(m.createdAt).toLocaleString('fa-IR', {
                dateStyle: 'short',
                timeStyle: 'short'
              })}
            </time>
          </article>
        ))}

        {!items.length && (
          <div className="empty">
            هنوز پیامی ارسال نشده؛ اولین پیام را شما شروع کنید.
          </div>
        )}

        <div ref={end} />
      </div>

      <form className="message-compose" onSubmit={send}>
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          maxLength={1500}
          placeholder="پیام خود را بنویسید..."
          disabled={!connected}
        />
        <button
          className="btn primary"
          disabled={!connected || !text.trim()}
        >
          ارسال ↗
        </button>
      </form>
    </div>
  )
}
