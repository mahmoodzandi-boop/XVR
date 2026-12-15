
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { Player, Tactic } from '../types'

type Point = { x: number; y: number }
type Side = 'home' | 'away'
type Actor = {
  id: string
  name: string
  number: number
  x: number
  y: number
}
type Mark = NonNullable<Tactic['marks']>[number]
type Frame = {
  id: string
  label: string
  home: Actor[]
  away: Actor[]
  ball: Point
}
type ExtendedTactic = Tactic & {
  opponents?: Actor[]
  ball?: Point
  frames?: Frame[]
}

type Props = {
  players: Player[]
  tactics: Tactic[]
  onSave: (tactic: Tactic) => void
  onDelete: (id: string) => void
  onActivity: (text: string) => void
  readOnly?: boolean
}

type Tool = 'move' | 'pass' | 'run' | 'line' | 'erase'

const uid = () => crypto.randomUUID()
const clamp = (n: number) => Math.max(2, Math.min(98, n))

const formations: Record<string, Point[]> = {
  '۲-۲': [
    { x: 50, y: 84 }, { x: 25, y: 60 },
    { x: 75, y: 60 }, { x: 25, y: 32 },
    { x: 75, y: 32 }
  ],
  '۱-۲-۱': [
    { x: 50, y: 84 }, { x: 50, y: 65 },
    { x: 25, y: 45 }, { x: 75, y: 45 },
    { x: 50, y: 23 }
  ],
  '۳-۱': [
    { x: 50, y: 84 }, { x: 20, y: 55 },
    { x: 50, y: 55 }, { x: 80, y: 55 },
    { x: 50, y: 25 }
  ],
  '۴-۰': [
    { x: 50, y: 84 }, { x: 18, y: 59 },
    { x: 39, y: 48 }, { x: 61, y: 48 },
    { x: 82, y: 59 }
  ],
  '۱-۱-۲': [
    { x: 50, y: 84 }, { x: 50, y: 65 },
    { x: 50, y: 45 }, { x: 25, y: 25 },
    { x: 75, y: 25 }
  ]
}

const opponentFormation: Point[] = [
  { x: 50, y: 16 },
  { x: 25, y: 36 },
  { x: 75, y: 36 },
  { x: 25, y: 59 },
  { x: 75, y: 59 }
]

const initialBall = { x: 50, y: 84 }

function makeHome(players: Player[]): Actor[] {
  return players.slice(0, 5).map((p, i) => ({
    id: p.id,
    name: p.name,
    number: p.jersey || i + 1,
    x: formations['۲-۲'][i].x,
    y: formations['۲-۲'][i].y
  }))
}

function makeAway(): Actor[] {
  return opponentFormation.map((p, i) => ({
    id: `opponent-${i + 1}`,
    name: `حریف ${i + 1}`,
    number: i + 1,
    x: p.x,
    y: p.y
  }))
}

function copyActors(actors: Actor[]): Actor[] {
  return actors.map(a => ({ ...a }))
}

function interpolate(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function interpolateActors(a: Actor[], b: Actor[], t: number): Actor[] {
  return b.map(target => {
    const source = a.find(x => x.id === target.id) ?? target
    return {
      ...target,
      x: interpolate(source.x, target.x, t),
      y: interpolate(source.y, target.y, t)
    }
  })
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  home: Actor[],
  away: Actor[],
  ball: Point,
  width: number,
  height: number
) {
  ctx.clearRect(0, 0, width, height)

  ctx.fillStyle = '#17452f'
  ctx.fillRect(0, 0, width, height)

  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#194a33' : '#17432e'
    ctx.fillRect(0, i * height / 10, width, height / 10)
  }

  ctx.strokeStyle = 'rgba(255,255,255,.8)'
  ctx.lineWidth = 3
  ctx.strokeRect(4, 4, width - 8, height - 8)

  ctx.beginPath()
  ctx.moveTo(width / 2, 4)
  ctx.lineTo(width / 2, height - 4)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(width / 2, height / 2, height * .13, 0, Math.PI * 2)
  ctx.stroke()

  ctx.strokeRect(width * .32, 4, width * .36, height * .14)
  ctx.strokeRect(width * .32, height * .86, width * .36, height * .14)

  const drawActor = (actor: Actor, color: string) => {
    const x = actor.x / 100 * width
    const y = actor.y / 100 * height

    ctx.beginPath()
    ctx.arc(x, y, 22, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = '#f1d28d'
    ctx.stroke()

    ctx.fillStyle = '#fff'
    ctx.font = 'bold 17px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(actor.number), x, y)
  }

  home.forEach(a => drawActor(a, '#b58c40'))
  away.forEach(a => drawActor(a, '#bd4545'))

  const bx = ball.x / 100 * width
  const by = ball.y / 100 * height

  ctx.beginPath()
  ctx.arc(bx, by, 11, 0, Math.PI * 2)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#222'
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(bx, by, 4, 0, Math.PI * 2)
  ctx.fillStyle = '#222'
  ctx.fill()
}

export default function TacticsStudio({
  players,
  tactics,
  onSave,
  onDelete,
  onActivity,
  readOnly = false
}: Props) {
  const [selectedId, setSelectedId] = useState(tactics[0]?.id ?? '')
  const [name, setName] = useState('تاکتیک جدید')
  const [formation, setFormation] = useState('۲-۲')
  const [description, setDescription] = useState('')
  const [home, setHome] = useState<Actor[]>(() => makeHome(players))
  const [away, setAway] = useState<Actor[]>(() => makeAway())
  const [ball, setBall] = useState<Point>(initialBall)
  const [marks, setMarks] = useState<Mark[]>([])
  const [frames, setFrames] = useState<Frame[]>([])
  const [tool, setTool] = useState<Tool>('move')
  const [drag, setDrag] = useState<{ id: string; side: Side } | null>(null)
  const [drawingStart, setDrawingStart] = useState<Point | null>(null)
  const [drawingEnd, setDrawingEnd] = useState<Point | null>(null)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState(0)
  const [speed, setSpeed] = useState(1000)
  const [fromId, setFromId] = useState('')
  const [toId, setToId] = useState('')
  const [dirty, setDirty] = useState(false)
  const [exporting, setExporting] = useState(false)

  const courtRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const allActors = useMemo(() => [
    ...home.map(a => ({ ...a, side: 'home' as Side })),
    ...away.map(a => ({ ...a, side: 'away' as Side }))
  ], [home, away])

  const selectedTactic = tactics.find(t => t.id === selectedId)

  const availablePlayers = players.filter(
    p => !home.some(a => a.id === p.id)
  )

  const stopPlayback = () => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    setPlaying(false)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
    }
  }, [])

  useEffect(() => {
    if (!selectedId) return

    const tactic = tactics.find(t => t.id === selectedId) as ExtendedTactic | undefined
    if (!tactic) return

    stopPlayback()
    setName(tactic.name)
    setFormation(tactic.formation || '۲-۲')
    setDescription(tactic.description || '')
    setHome((tactic.positions || []).map(p => {
      const player = players.find(x => x.id === p.playerId)
      return {
        id: p.playerId,
        name: player?.name ?? 'بازیکن',
        number: player?.jersey ?? 0,
        x: p.x,
        y: p.y
      }
    }))
    setAway(tactic.opponents?.length ? copyActors(tactic.opponents) : makeAway())
    setBall(tactic.ball ?? initialBall)
    setMarks(tactic.marks || [])
    setFrames(tactic.frames?.length ? tactic.frames : [])
    setStep(0)
    setDirty(false)
  }, [selectedId, tactics, players])

  const markDirty = () => setDirty(true)

  const getPoint = (event: ReactPointerEvent<HTMLDivElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: clamp((event.clientX - rect.left) / rect.width * 100),
      y: clamp((event.clientY - rect.top) / rect.height * 100)
    }
  }

  const updateActor = (id: string, side: Side, point: Point) => {
    const setter = side === 'home' ? setHome : setAway
    setter(old => old.map(a =>
      a.id === id ? { ...a, x: point.x, y: point.y } : a
    ))
    markDirty()
  }

  const handleCourtMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const point = getPoint(event)

    if (drag && !readOnly) {
      updateActor(drag.id, drag.side, point)
      return
    }

    if (drawingStart) setDrawingEnd(point)
  }

  const handleCourtDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (readOnly) return

    const point = getPoint(event)

    if (tool === 'erase') {
      const index = marks.findIndex(m => {
        const d = Math.hypot(m.x1 - point.x, m.y1 - point.y)
        return d < 5
      })
      if (index >= 0) {
        setMarks(old => old.filter((_, i) => i !== index))
        markDirty()
      }
      return
    }

    if (tool !== 'move') {
      setDrawingStart(point)
      setDrawingEnd(point)
    }
  }

  const handleCourtUp = () => {
    setDrag(null)

    if (drawingStart && drawingEnd) {
      const distance = Math.hypot(
        drawingEnd.x - drawingStart.x,
        drawingEnd.y - drawingStart.y
      )

      if (distance > 2) {
        setMarks(old => [...old, {
          id: uid(),
          kind: tool === 'pass' ? 'pass' : tool === 'run' ? 'run' : 'line',
          x1: drawingStart.x,
          y1: drawingStart.y,
          x2: drawingEnd.x,
          y2: drawingEnd.y
        }])
        markDirty()
      }
    }

    setDrawingStart(null)
    setDrawingEnd(null)
  }

  const applyFormation = (value: string) => {
    const template = formations[value] || formations['۲-۲']
    setFormation(value)
    setHome(old => old.map((actor, index) => ({
      ...actor,
      x: template[index]?.x ?? actor.x,
      y: template[index]?.y ?? actor.y
    })))
    markDirty()
  }

  const addHomePlayer = (player: Player) => {
    if (home.length >= 5) {
      alert('حداکثر ۵ بازیکن می‌توانند در زمین باشند.')
      return
    }

    const p = formations[formation][home.length]
    setHome(old => [...old, {
      id: player.id,
      name: player.name,
      number: player.jersey,
      x: p?.x ?? 50,
      y: p?.y ?? 50
    }])
    markDirty()
  }

  const addOpponent = () => {
    if (away.length >= 5) {
      alert('حداکثر ۵ بازیکن حریف می‌توانند در زمین باشند.')
      return
    }

    const p = opponentFormation[away.length]
    setAway(old => [...old, {
      id: uid(),
      name: `حریف ${old.length + 1}`,
      number: old.length + 1,
      x: p.x,
      y: p.y
    }])
    markDirty()
  }

  const updateOpponent = (id: string, key: 'name' | 'number', value: string) => {
    setAway(old => old.map(a => a.id === id
      ? { ...a, [key]: key === 'number' ? Number(value) : value }
      : a
    ))
    markDirty()
  }

  const snapshot = (label: string): Frame => ({
    id: uid(),
    label,
    home: copyActors(home),
    away: copyActors(away),
    ball: { ...ball }
  })

  const addFrame = () => {
    setFrames(old => [...old, snapshot(`مرحله ${old.length + 1}`)])
    setDirty(true)
  }

  const removeFrame = (id: string) => {
    setFrames(old => old.filter(f => f.id !== id))
    setDirty(true)
  }

  const moveFrame = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= frames.length) return

    const next = [...frames]
    ;[next[index], next[target]] = [next[target], next[index]]
    setFrames(next)
    setDirty(true)
  }

  const loadFrame = (frame: Frame, index: number) => {
    stopPlayback()
    setHome(copyActors(frame.home))
    setAway(copyActors(frame.away))
    setBall({ ...frame.ball })
    setStep(index)
    setDirty(true)
  }

  const addPass = () => {
    const from = allActors.find(a => a.id === fromId)
    const to = allActors.find(a => a.id === toId)

    if (!from || !to || from.id === to.id) {
      alert('بازیکن پاس‌دهنده و دریافت‌کننده را انتخاب کن.')
      return
    }

    const nextBall = { x: to.x, y: to.y }

    setMarks(old => [...old, {
      id: uid(),
      kind: 'pass',
      x1: from.x,
      y1: from.y,
      x2: to.x,
      y2: to.y
    }])

    setFrames(old => [...old, {
      id: uid(),
      label: `پاس ${from.name} به ${to.name}`,
      home: copyActors(home),
      away: copyActors(away),
      ball: nextBall
    }])

    setBall(nextBall)
    setDirty(true)
  }

  const play = () => {
    if (!frames.length) {
      alert('ابتدا حداقل یک مرحله به سناریو اضافه کن.')
      return
    }

    if (playing) {
      stopPlayback()
      return
    }

    if (step >= frames.length - 1) setStep(-1)

    setPlaying(true)
    let current = step >= frames.length - 1 ? 0 : step + 1

    timerRef.current = setInterval(() => {
      const frame = frames[current]
      if (!frame) {
        stopPlayback()
        return
      }

      setHome(copyActors(frame.home))
      setAway(copyActors(frame.away))
      setBall({ ...frame.ball })
      setStep(current)

      current += 1
      if (current >= frames.length) stopPlayback()
    }, speed)
  }

  const saveTactic = () => {
    if (!name.trim()) {
      alert('نام تاکتیک را وارد کن.')
      return
    }

    if (!home.length) {
      alert('حداقل یک بازیکن از ورجا باید در زمین باشد.')
      return
    }

    const tactic: ExtendedTactic = {
      id: selectedId || uid(),
      name: name.trim(),
      formation,
      description,
      positions: home.map(a => ({
        playerId: a.id,
        x: a.x,
        y: a.y
      })),
      marks,
      opponents: copyActors(away),
      ball: { ...ball },
      frames
    }

    onSave(tactic)
    setSelectedId(tactic.id)
    setDirty(false)
    onActivity(`ذخیره تاکتیک «${tactic.name}»`)
  }

  const newTactic = () => {
    stopPlayback()
    setSelectedId('')
    setName('تاکتیک جدید')
    setFormation('۲-۲')
    setDescription('')
    setHome(makeHome(players))
    setAway(makeAway())
    setBall(initialBall)
    setMarks([])
    setFrames([])
    setStep(0)
    setDirty(true)
  }

  const deleteTactic = () => {
    if (!selectedId || !selectedTactic) return
    if (!confirm(`تاکتیک «${selectedTactic.name}» حذف شود؟`)) return

    stopPlayback()
    onDelete(selectedId)
    onActivity(`حذف تاکتیک «${selectedTactic.name}»`)
    setSelectedId('')
    setName('تاکتیک جدید')
    setHome(makeHome(players))
    setAway(makeAway())
    setBall(initialBall)
    setMarks([])
    setFrames([])
    setDirty(false)
  }

  const exportPNG = () => {
    const canvas = document.createElement('canvas')
    canvas.width = 1600
    canvas.height = 900
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    drawScene(ctx, home, away, ball, canvas.width, canvas.height)

    const link = document.createElement('a')
    link.download = `${name || 'XVR-tactic'}.png`
    link.href = canvas.toDataURL('image/png')
    link.click()
  }

  const exportWebM = async () => {
    if (!frames.length) {
      alert('برای خروجی ویدئویی ابتدا مراحل تاکتیک را ثبت کن.')
      return
    }

    if (!('MediaRecorder' in window) || !HTMLCanvasElement.prototype.captureStream) {
      alert('مرورگر شما از ضبط WebM پشتیبانی نمی‌کند.')
      return
    }

    setExporting(true)

    try {
      const canvas = document.createElement('canvas')
      canvas.width = 1280
      canvas.height = 720

      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unavailable')

      const stream = canvas.captureStream(30)
      const mime = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm'
      ].find(type => MediaRecorder.isTypeSupported(type))

      if (!mime) throw new Error('WebM unavailable')

      const recorder = new MediaRecorder(stream, { mimeType: mime })
      const chunks: BlobPart[] = []

      recorder.ondataavailable = event => {
        if (event.data.size) chunks.push(event.data)
      }

      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime }))
        recorder.onerror = () => reject(new Error('Recording failed'))
      })

      recorder.start()

      const sequence = frames.length === 1
        ? [frames[0], frames[0]]
        : frames

      for (let i = 0; i < sequence.length - 1; i++) {
        const from = sequence[i]
        const to = sequence[i + 1]
        const duration = 1100
        const start = performance.now()

        await new Promise<void>(resolve => {
          const render = (now: number) => {
            const t = Math.min(1, (now - start) / duration)

            const h = interpolateActors(from.home, to.home, t)
            const a = interpolateActors(from.away, to.away, t)
            const b = {
              x: interpolate(from.ball.x, to.ball.x, t),
              y: interpolate(from.ball.y, to.ball.y, t)
            }

            drawScene(ctx, h, a, b, canvas.width, canvas.height)

            if (t < 1) requestAnimationFrame(render)
            else resolve()
          }

          requestAnimationFrame(render)
        })
      }

      await new Promise(resolve => setTimeout(resolve, 500))
      recorder.stop()

      const blob = await finished
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `${name || 'XVR-tactic'}.webm`
      link.click()

      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch (error) {
      console.error(error)
      alert('ساخت خروجی ویدئویی ناموفق بود. مرورگر را بررسی کن.')
    } finally {
      setExporting(false)
    }
  }

  const tools: { id: Tool; label: string }[] = [
    { id: 'move', label: 'جابه‌جایی' },
    { id: 'pass', label: 'مسیر پاس' },
    { id: 'run', label: 'مسیر حرکت' },
    { id: 'line', label: 'خط راهنما' },
    { id: 'erase', label: 'پاک‌کن' }
  ]

  return (
    <section className="xvr-tactics" dir="rtl">
      <style>{`
        .xvr-tactics{display:flex;flex-direction:column;gap:16px;color:var(--text,#eee);width:100%}
        .xt-head{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
        .xt-head h2{margin:6px 0;font-size:22px}
        .xt-head p,.xt-muted{font-size:12px;color:var(--muted,#999);line-height:1.8}
        .xt-layout{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:14px;align-items:start}
        .xt-card{background:var(--panel,rgba(255,255,255,.04));border:1px solid var(--border,rgba(255,255,255,.1));border-radius:13px;padding:13px;min-width:0}
        .xt-card h3{font-size:14px;margin:0 0 12px}
        .xt-card label{display:block;font-size:12px;color:var(--muted,#aaa);margin-bottom:6px}
        .xt-card input,.xt-card select,.xt-card textarea{width:100%;box-sizing:border-box;background:var(--input,rgba(0,0,0,.2));color:inherit;border:1px solid var(--border,rgba(255,255,255,.15));border-radius:8px;padding:9px;font:inherit;font-size:12px;margin-bottom:10px}
        .xt-card textarea{min-height:65px;resize:vertical}
        .xt-side{display:flex;flex-direction:column;gap:12px}
        .xt-btn{border:1px solid var(--border,rgba(255,255,255,.15));background:rgba(255,255,255,.05);color:inherit;border-radius:8px;padding:9px 11px;font:inherit;font-size:12px;cursor:pointer}
        .xt-btn:disabled{opacity:.4;cursor:not-allowed}
        .xt-primary{background:#bd9954;color:#17130b;border-color:#bd9954;font-weight:700}
        .xt-danger{color:#ff9999}
        .xt-actions{display:flex;gap:7px;flex-wrap:wrap}
        .xt-tools{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}
        .xt-tool.active{border-color:#d0aa60;background:rgba(208,170,96,.15);color:#e7c77f}
        .xt-court-wrap{background:#111914;border:1px solid rgba(255,255,255,.12);border-radius:14px;padding:12px;min-width:0}
        .xt-court-head{display:flex;justify-content:space-between;gap:8px;align-items:center;color:#ddd;font-size:12px;margin-bottom:10px}
        .xt-court{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;border:2px solid rgba(255,255,255,.7);border-radius:7px;background:repeating-linear-gradient(90deg,#17432f 0,#17432f 10%,#194a33 10%,#194a33 20%);touch-action:none;user-select:none}
        .xt-court:before{content:"";position:absolute;left:50%;top:0;bottom:0;border-left:1px solid #ffffff88}
        .xt-court:after{content:"";position:absolute;width:18%;aspect-ratio:1;border:1px solid #ffffff88;border-radius:50%;left:50%;top:50%;transform:translate(-50%,-50%)}
        .xt-box{position:absolute;width:15%;height:45%;top:27.5%;border:1px solid #ffffff99}
        .xt-box.left{left:0;border-left:0}.xt-box.right{right:0;border-right:0}
        .xt-goal{position:absolute;top:42%;height:16%;width:2%;border:2px solid #fff;background:#ffffff20}
        .xt-goal.left{left:0;border-left:0}.xt-goal.right{right:0;border-right:0}
        .xt-actor{position:absolute;z-index:4;transform:translate(-50%,-50%);width:39px;height:39px;border-radius:50%;border:2px solid #f1d28d;color:#fff;display:flex;align-items:center;justify-content:center;flex-direction:column;cursor:grab;box-shadow:0 3px 12px #0009;padding:0;touch-action:none;transition:left .85s ease,top .85s ease}
        .xt-actor.home{background:#a27b35}.xt-actor.away{background:#a93434}
        .xt-actor b{font-size:13px}.xt-actor small{font-size:8px;max-width:36px;overflow:hidden;white-space:nowrap}
        .xt-ball{position:absolute;z-index:5;width:15px;height:15px;border-radius:50%;background:#fff;border:2px solid #222;transform:translate(-50%,-50%);box-shadow:0 2px 6px #0008;transition:left .85s linear,top .85s linear;pointer-events:none}
        .xt-svg{position:absolute;inset:0;width:100%;height:100%;z-index:2;pointer-events:none}
        .xt-legend{display:flex;gap:15px;flex-wrap:wrap;margin-top:10px;font-size:11px;color:#ccc}
        .xt-legend span:before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;margin-left:5px;background:#a27b35}
        .xt-legend .red:before{background:#a93434}.xt-legend .white:before{background:#fff}
        .xt-frames{display:flex;flex-direction:column;gap:6px}
        .xt-frame{display:flex;align-items:center;gap:5px;border:1px solid var(--border,rgba(255,255,255,.1));border-radius:8px;padding:7px;font-size:11px}
        .xt-frame.active{border-color:#c5a15a;background:rgba(197,161,90,.12)}
        .xt-frame span{flex:1}
        .xt-frame button{border:0;background:transparent;color:inherit;cursor:pointer}
        .xt-player-edit{display:flex;gap:5px;align-items:center;margin-bottom:7px}
        .xt-player-edit input{margin:0;min-width:0}
        .xt-player-edit .number{width:48px}
        .xt-status{font-size:11px;color:#d9bd7a;margin-top:8px}
        @media(max-width:850px){.xt-layout{grid-template-columns:1fr}.xt-side{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}}
        @media(max-width:520px){.xt-side{grid-template-columns:1fr}.xt-actor{width:30px;height:30px}.xt-actor b{font-size:10px}.xt-actor small{font-size:7px}.xt-court-wrap{padding:6px}}
      `}</style>

      <header className="xt-head">
        <div>
          <span className="eyebrow">VERJA PERFORMANCE LAB · XVR TACTICAL ENGINE</span>
          <h2>استودیوی حرفه‌ای تاکتیک</h2>
          <p>طراحی دو تیم، گردش توپ، اجرای سناریو و خروجی ویدئویی</p>
        </div>
        <span className="xt-muted">
          {playing ? '● در حال اجرای سناریو' : '● آماده طراحی'}
        </span>
      </header>

      <div className="xt-layout">
        <div>
          <div className="xt-court-wrap">
            <div className="xt-court-head">
              <b>زمین تاکتیکی ورجا</b>
              <span>ورجا {home.length} · حریف {away.length}</span>
            </div>

            <div
              ref={courtRef}
              className="xt-court"
              onPointerDown={handleCourtDown}
              onPointerMove={handleCourtMove}
              onPointerUp={handleCourtUp}
              onPointerCancel={handleCourtUp}
              onPointerLeave={handleCourtUp}
            >
              <div className="xt-box left" />
              <div className="xt-box right" />
              <div className="xt-goal left" />
              <div className="xt-goal right" />

              <svg className="xt-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
                {marks.map(m => (
                  <g key={m.id}>
                    <line
                      x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2}
                      stroke={m.kind === 'pass' ? '#ffe08a' : m.kind === 'run' ? '#62d8ff' : '#fff'}
                      strokeWidth=".8"
                      strokeDasharray={m.kind === 'run' ? '2 1.5' : undefined}
                    />
                    {m.kind === 'pass' && (
                      <path
                        d={`M ${m.x2 - 2} ${m.y2 - 1.5} L ${m.x2} ${m.y2} L ${m.x2 - 2} ${m.y2 + 1.5}`}
                        stroke="#ffe08a" strokeWidth=".8" fill="none"
                      />
                    )}
                  </g>
                ))}
                {drawingStart && drawingEnd && (
                  <line
                    x1={drawingStart.x} y1={drawingStart.y}
                    x2={drawingEnd.x} y2={drawingEnd.y}
                    stroke="#fff" strokeWidth=".8" strokeDasharray="2 1"
                  />
                )}
              </svg>

              {allActors.map(actor => (
                <button
                  key={actor.id}
                  type="button"
                  className={`xt-actor ${actor.side}`}
                  style={{ left: `${actor.x}%`, top: `${actor.y}%` }}
                  title={actor.name}
                  disabled={readOnly || tool !== 'move'}
                  onPointerDown={event => {
                    event.stopPropagation()
                    if (readOnly || tool !== 'move') return
                    setDrag({ id: actor.id, side: actor.side })
                    event.currentTarget.setPointerCapture(event.pointerId)
                  }}
                  onPointerUp={() => setDrag(null)}
                >
                  <b>{actor.number}</b>
                  <small>{actor.name}</small>
                </button>
              ))}

              <div
                className="xt-ball"
                style={{ left: `${ball.x}%`, top: `${ball.y}%` }}
                title="توپ"
              />
            </div>

            <div className="xt-legend">
              <span>بازیکنان ورجا</span>
              <span className="red">بازیکنان حریف</span>
              <span className="white">توپ</span>
            </div>
            <p className="xt-muted">
              {readOnly
                ? 'حالت مشاهده تاکتیک فعال است.'
                : tool === 'move'
                  ? 'بازیکنان را روی زمین بگیر و جابه‌جا کن.'
                  : 'برای ترسیم مسیر، روی زمین بکش.'}
            </p>
          </div>

          <div className="xt-card" style={{ marginTop: 12 }}>
            <h3>تایم‌لاین اجرای تاکتیک</h3>
            <div className="xt-actions">
              <button className="xt-btn xt-primary" disabled={readOnly || !frames.length} onClick={play}>
                {playing ? 'Ⅱ توقف' : '▶ اجرای سناریو'}
              </button>
              <button className="xt-btn" disabled={readOnly} onClick={addFrame}>
                ＋ ثبت مرحله فعلی
              </button>
              <button className="xt-btn" onClick={() => {
                stopPlayback()
                if (frames[0]) loadFrame(frames[0], 0)
              }}>
                ↶ شروع مجدد
              </button>
            </div>

            <div style={{ marginTop: 12 }}>
              <label className="xt-muted">سرعت اجرای انیمیشن</label>
              <select
                value={speed}
                disabled={readOnly}
                onChange={e => setSpeed(Number(e.target.value))}
                className="xt-btn"
                style={{ width: '100%', marginTop: 5 }}
              >
                <option value={1800}>آهسته</option>
                <option value={1000}>معمولی</option>
                <option value={550}>سریع</option>
              </select>
            </div>

            <div className="xt-frames" style={{ marginTop: 12 }}>
              {frames.map((frame, index) => (
                <div className={`xt-frame ${step === index ? 'active' : ''}`} key={frame.id}>
                  <span>{index + 1}. {frame.label}</span>
                  <button disabled={readOnly} onClick={() => moveFrame(index, -1)}>↑</button>
                  <button disabled={readOnly} onClick={() => moveFrame(index, 1)}>↓</button>
                  <button onClick={() => loadFrame(frame, index)}>نمایش</button>
                  {!readOnly && (
                    <button className="xt-danger" onClick={() => removeFrame(frame.id)}>×</button>
                  )}
                </div>
              ))}
              {!frames.length && (
                <p className="xt-muted">هنوز مرحله‌ای ثبت نشده است. ابتدا بازیکنان را بچین و سپس مرحله را ثبت کن.</p>
              )}
            </div>
          </div>
        </div>

        <aside className="xt-side">
          <div className="xt-card">
            <h3>مدیریت تاکتیک</h3>
            <label>سناریوهای ذخیره‌شده</label>
            <select value={selectedId} onChange={e => setSelectedId(e.target.value)}>
              <option value="">سناریوی جدید</option>
              {tactics.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>

            {!readOnly && (
              <div className="xt-actions">
                <button className="xt-btn" onClick={newTactic}>＋ جدید</button>
                <button className="xt-btn xt-danger" disabled={!selectedId} onClick={deleteTactic}>حذف</button>
              </div>
            )}

            <label style={{ marginTop: 12 }}>نام تاکتیک</label>
            <input value={name} disabled={readOnly} onChange={e => { setName(e.target.value); markDirty() }} />

            <label>آرایش ورجا</label>
            <select value={formation} disabled={readOnly} onChange={e => applyFormation(e.target.value)}>
              {Object.keys(formations).map(f => <option key={f}>{f}</option>)}
            </select>

            <label>توضیحات</label>
            <textarea value={description} disabled={readOnly} onChange={e => { setDescription(e.target.value); markDirty() }} />

            {!readOnly && (
              <button className="xt-btn xt-primary" style={{ width: '100%' }} onClick={saveTactic}>
                ذخیره تاکتیک
              </button>
            )}
            {dirty && !readOnly && <p className="xt-status">تغییرات ذخیره‌نشده داری.</p>}
          </div>

          <div className="xt-card">
            <h3>ابزار طراحی</h3>
            <div className="xt-tools">
              {tools.map(t => (
                <button
                  key={t.id}
                  disabled={readOnly}
                  className={`xt-btn xt-tool ${tool === t.id ? 'active' : ''}`}
                  onClick={() => setTool(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {!readOnly && (
              <button className="xt-btn" style={{ width: '100%', marginTop: 9 }} onClick={() => {
                setMarks([])
                markDirty()
              }}>
                پاک کردن مسیرها
              </button>
            )}
          </div>

          <div className="xt-card">
            <h3>بازیکنان ورجا</h3>
            <p className="xt-muted">{home.length} از ۵ بازیکن</p>
            {home.map(a => (
              <div className="xt-player-edit" key={a.id}>
                <span style={{ flex: 1, fontSize: 11 }}>{a.name}</span>
                {!readOnly && (
                  <button className="xt-btn xt-danger" onClick={() => {
                    setHome(old => old.filter(x => x.id !== a.id))
                    markDirty()
                  }}>×</button>
                )}
              </div>
            ))}
            {!readOnly && availablePlayers.length > 0 && home.length < 5 && (
              <select value="" onChange={e => {
                const p = players.find(x => x.id === e.target.value)
                if (p) addHomePlayer(p)
              }}>
                <option value="">افزودن بازیکن...</option>
                {availablePlayers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            )}
          </div>

          <div className="xt-card">
            <h3>تیم حریف</h3>
            <p className="xt-muted">{away.length} از ۵ بازیکن</p>
            {away.map(a => (
              <div className="xt-player-edit" key={a.id}>
                <input
                  value={a.name}
                  disabled={readOnly}
                  onChange={e => updateOpponent(a.id, 'name', e.target.value)}
                />
                <input
                  className="number"
                  type="number"
                  value={a.number}
                  disabled={readOnly}
                  onChange={e => updateOpponent(a.id, 'number', e.target.value)}
                />
                {!readOnly && (
                  <button className="xt-btn xt-danger" onClick={() => {
                    setAway(old => old.filter(x => x.id !== a.id))
                    markDirty()
                  }}>×</button>
                )}
              </div>
            ))}
            {!readOnly && away.length < 5 && (
              <button className="xt-btn" style={{ width: '100%' }} onClick={addOpponent}>
                ＋ افزودن بازیکن حریف
              </button>
            )}
          </div>

          <div className="xt-card">
            <h3>شبیه‌سازی پاس توپ</h3>
            <label>پاس‌دهنده</label>
            <select value={fromId} disabled={readOnly} onChange={e => setFromId(e.target.value)}>
              <option value="">انتخاب بازیکن</option>
              {allActors.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>

            <label>دریافت‌کننده</label>
            <select value={toId} disabled={readOnly} onChange={e => setToId(e.target.value)}>
              <option value="">انتخاب بازیکن</option>
              {allActors.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>

            {!readOnly && (
              <button className="xt-btn xt-primary" style={{ width: '100%' }} onClick={addPass}>
                ارسال پاس و ثبت مرحله
              </button>
            )}
            <p className="xt-muted">پاس در تایم‌لاین ذخیره می‌شود و هنگام اجرا، توپ به موقعیت بازیکن دریافت‌کننده حرکت می‌کند.</p>
          </div>

          <div className="xt-card">
            <h3>خروجی و اشتراک‌گذاری</h3>
            <button className="xt-btn" style={{ width: '100%', marginBottom: 7 }} onClick={exportPNG}>
              دریافت تصویر PNG
            </button>
            <button
              className="xt-btn xt-primary"
              style={{ width: '100%' }}
              disabled={exporting || !frames.length}
              onClick={exportWebM}
            >
              {exporting ? 'در حال ساخت ویدئو...' : 'ساخت ویدئوی متحرک WebM'}
            </button>
            <p className="xt-muted">
              خروجی ویدئو شامل حرکت بازیکنان و توپ بین مراحل ثبت‌شده است.
            </p>
          </div>
        </aside>
      </div>
    </section>
  )
}
