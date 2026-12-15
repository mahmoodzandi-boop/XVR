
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

export default function Messenger({ user, data }: { user: User; data: AppData }) {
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
  const [pollVotes, setPollVotes] = useState<Record<string, Record<string, number>>>({})
  const [notifications, setNotifications] = useState(false)

  const ws = useRef<WebSocket | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const retryCount = useRef(0)
  const active = useRef(true)
  const autoScroll = useRef(true)

  function applyIncoming(message: Message, countUnread = false) {
    const data = unpack(message.text)

    if (data?.kind === 'delete') { setItems(old => old.filter(item => item.id !== data.targetId)); return }
    if (data?.kind === 'vote') { setPollVotes(old => ({ ...old, [data.targetId]: { ...(old[data.targetId] || {}), [message.senderId]: data.option } })); return }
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
      ? { ...message, text: data.text, replyTo: data.replyTo, font: data.font }
      : data?.kind === 'shiron'
        ? { ...message, senderId: 'shiron', senderName: 'شیرون', senderRole: 'bot', text: data.answer }
        : message

    setItems(old =>
      old.some(item => item.id === visible.id)
        ? old
        : [...old, visible]
    )

    if (countUnread && visible.senderId !== user.id) {
      if (notifications && 'Notification' in window && Notification.permission === 'granted' && document.hidden) {
        new Notification(`پیام جدید از ${visible.senderName}`, { body: visible.text.slice(0, 120), icon: '/icon.svg' })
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

  function applyHistory(messages: Message[]) {
    setItems([])
    setReactions({})

    messages.forEach(message => {
      const data = unpack(message.text)

        if (data?.kind === 'delete') { setItems(old => old.filter(item => item.id !== data.targetId)) }
      else if (data?.kind === 'vote') { setPollVotes(old => ({ ...old, [data.targetId]: { ...(old[data.targetId] || {}), [message.senderId]: data.option } })) }
      else if (data?.kind === 'edit') {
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
          ? { ...message, text: data.text, replyTo: data.replyTo, font: data.font }
          : data?.kind === 'shiron'
            ? { ...message, senderId: 'shiron', senderName: 'شیرون', senderRole: 'bot', text: data.answer }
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

  function answerShiron(query: string): string {
    const q = query.toLocaleLowerCase('fa-IR')
    const coachMessages = items.filter(m => m.senderRole === 'coach' && !unpack(m.text)).slice(-1)
    const today = new Date().toISOString().slice(0, 10)
    const nextTraining = [...data.trainings].filter(t => t.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0]
    const nextMatch = [...data.matches].filter(m => m.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0]
    if (/آخرین پیام.*مربی|مربی.*چی گفت|پیام.*نصرتی/.test(q)) return coachMessages[0] ? `آخرین پیام ثبت‌شده از ${coachMessages[0].senderName}: «${coachMessages[0].text}»` : 'هنوز پیام قابل‌نمایشی از سرمربی در تاریخچه گفتگو پیدا نکردم.'
    if (/تمرین|جلسه بعدی/.test(q)) return nextTraining ? `برنامه تمرین بعدی ورجا:\n${nextTraining.title}\nتاریخ: ${nextTraining.date} · ساعت: ${nextTraining.time}\nمکان: ${nextTraining.location}${nextTraining.notes ? `\nتوضیحات: ${nextTraining.notes}` : ''}` : 'در حال حاضر تمرین آینده‌ای در برنامه ثبت نشده است.'
    if (/مسابقه|بازی بعدی/.test(q)) return nextMatch ? `مسابقه بعدی ورجا با ${nextMatch.opponent}\nتاریخ: ${nextMatch.date}\nمکان: ${nextMatch.venue || 'ثبت نشده'}\nرقابت: ${nextMatch.competition || 'ثبت نشده'}` : 'مسابقه آینده‌ای در برنامه ثبت نشده است.'
    if (/تاکتیک|آرایش/.test(q)) return data.tactics.length ? 'تاکتیک‌های ثبت‌شده:\n' + data.tactics.map(t => `• ${t.name} (${t.formation || 'بدون آرایش'})${t.description ? ` — ${t.description}` : ''}`).join('\n') : 'هنوز تاکتیکی در سامانه ثبت نشده است.'
    if (/بازیکن|ترکیب|اعضا/.test(q)) return `فهرست ورجا (${data.players.length} بازیکن):\n` + data.players.map((p, i) => `${i + 1}. ${p.name} · ${p.position} · شماره ${p.jersey}`).join('\n')
    if (/سرمربی|مربی/.test(q)) return 'سرمربی تیم ورجا آقای نصرتی هستند.'
    return `من شیرون، دستیار اطلاعاتی ورجا هستم. بر اساس داده‌های فعلی باشگاه، ${data.players.length} بازیکن، ${data.trainings.length} تمرین، ${data.matches.length} مسابقه و ${data.tactics.length} تاکتیک در سامانه ثبت شده است. برای پاسخ دقیق‌تر، درباره تمرین بعدی، مسابقه، تاکتیک‌ها، بازیکنان یا آخرین پیام مربی از من بپرس.`
  }

  function send(e?: FormEvent) {
    e?.preventDefault()

    const value = text.trim()
    if (!value) return

    if (sendEnvelope({
      kind: 'message',
      text: value,
      replyTo: reply?.id,
      font
    })) {
      if (/شیرون/i.test(value)) {
        const question = value.replace(/@?شیرون/gi, '').replace(/[،,:：]/g, ' ').trim() || 'درباره باشگاه ورجا چه می‌دانی؟'
        sendEnvelope({ kind: 'shiron', query: question, answer: answerShiron(question) })
      }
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

  function deleteMessage(message: Message) {
    if (!(message.senderId === user.id || user.role === 'coach' || user.role === 'admin')) return
    if (confirm('این پیام برای همه حذف شود؟')) sendEnvelope({ kind: 'delete', targetId: message.id })
  }
  function createPoll() {
    const options = pollOptions.map(x => x.trim()).filter(Boolean).slice(0, 6)
    if (!pollQuestion.trim() || options.length < 2) return
    if (sendEnvelope({ kind: 'poll', question: pollQuestion.trim(), options })) { setPollQuestion(''); setPollOptions(['', '']); setShowPoll(false) }
  }
  function shareWidget(type: 'training' | 'match' | 'tactic', item: Record<string, unknown>) { sendEnvelope({ kind: 'widget', widgetType: type, item }) }
  async function enableNotifications() {
    if (!('Notification' in window)) { setStatus('مرورگر از اعلان پشتیبانی نمی‌کند'); return }
    const permission = await Notification.requestPermission(); setNotifications(permission === 'granted')
    setStatus(permission === 'granted' ? 'اعلان پیام‌های جدید فعال شد' : 'اجازه اعلان داده نشد')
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
    <div className={`messenger-shell xvr-advanced ${glow ? "xvr-glow-on" : ""}`} style={{ fontFamily: font }}>
      <div className="messenger-top">
        <div className="messenger-avatar">V</div>

        <div className="messenger-heading">
          <b>گفتگوی عمومی ورجا</b>
          <small>{items.length} پیام · {status}</small>
        </div>

        <i className={connected ? 'online-dot' : 'offline-dot'} />

        <button type="button" className="xvr-tool" onClick={enableNotifications} title="اعلان‌ها">🔔</button>
        <button type="button" className="xvr-tool" onClick={() => setGlow(v => !v)} title="نور متحرک">✨</button>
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

              {(() => {
                const payload = unpack(message.text)
                if (payload?.kind === 'poll') {
                  const votes = pollVotes[message.id] || {}; const total = Object.keys(votes).length
                  return <div className="xvr-poll"><b>📊 {payload.question}</b>{payload.options.map((option, i) => { const count = Object.values(votes).filter(v => v === i).length; return <button type="button" key={i} className={votes[user.id] === i ? 'chosen' : ''} onClick={() => sendEnvelope({kind:'vote',targetId:message.id,option:i})}><span>{option}</span><small>{count} رأی · {total ? Math.round(count/total*100) : 0}%</small><i style={{width:`${total ? count/total*100 : 0}%`}}/></button>})}</div>
                }
                if (payload?.kind === 'widget') return <div className="xvr-shared-widget"><small>ویجت اشتراکی · {payload.widgetType === 'training' ? 'تمرین' : payload.widgetType === 'match' ? 'مسابقه' : 'تاکتیک'}</small><b>{String(payload.item.title || payload.item.opponent || payload.item.name || 'مورد اشتراکی')}</b><p>{String(payload.item.date || payload.item.formation || payload.item.description || '')}</p></div>
                return <p style={{fontFamily: message.font || 'inherit'}}>{message.text}</p>
              })()}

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

                {own && message.senderId !== 'shiron' && <button type="button" onClick={() => startEdit(message)}>ویرایش</button>}
                {message.senderId !== 'shiron' && (own || user.role === 'coach' || user.role === 'admin') && <button type="button" onClick={() => deleteMessage(message)}>حذف</button>}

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

      {showPoll && <div className="xvr-poll-builder"><b>ساخت نظرسنجی</b><input value={pollQuestion} onChange={e=>setPollQuestion(e.target.value)} placeholder="سؤال نظرسنجی"/>{pollOptions.map((option,i)=><input key={i} value={option} onChange={e=>setPollOptions(old=>old.map((x,n)=>n===i?e.target.value:x))} placeholder={`گزینه ${i+1}`}/>)}<div><button type="button" onClick={()=>setPollOptions(old=>old.length<6?[...old,'']:old)}>افزودن گزینه</button><button type="button" onClick={createPoll}>ارسال نظرسنجی</button><button type="button" onClick={()=>setShowPoll(false)}>انصراف</button></div></div>}
      <div className="xvr-compose-tools"><button type="button" onClick={()=>setShowPoll(v=>!v)}>📊 نظرسنجی</button><select aria-label="فونت" value={font} onChange={e=>setFont(e.target.value)}><option value="inherit">فونت پیش‌فرض</option><option value="Tahoma">Tahoma</option><option value="Arial">Arial</option><option value="serif">Serif</option><option value="monospace">Monospace</option></select><span>ویجت:</span>{data.trainings.slice(0,1).map(x=><button key={x.id} type="button" onClick={()=>shareWidget('training',{title:x.title,date:x.date,time:x.time,location:x.location,notes:x.notes})}>آخرین تمرین</button>)}{data.matches.slice(0,1).map(x=><button key={x.id} type="button" onClick={()=>shareWidget('match',{opponent:x.opponent,date:x.date,venue:x.venue,competition:x.competition})}>مسابقه</button>)}{data.tactics.slice(0,1).map(x=><button key={x.id} type="button" onClick={()=>shareWidget('tactic',{name:x.name,formation:x.formation,description:x.description})}>تاکتیک</button>)}</div>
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
