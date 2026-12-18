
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
  height: number,
  marks: Mark[] = []
) {
  ctx.clearRect(0, 0, width, height)

  const turf = ctx.createLinearGradient(0, 0, width, height)
  turf.addColorStop(0, '#1b6845')
  turf.addColorStop(0.5, '#124b34')
  turf.addColorStop(1, '#0d3b2a')
  ctx.fillStyle = turf
  ctx.fillRect(0, 0, width, height)

  const stripeHeight = height / 12
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0
      ? 'rgba(255,255,255,.025)'
      : 'rgba(0,0,0,.055)'
    ctx.fillRect(0, i * stripeHeight, width, stripeHeight)
  }

  const margin = Math.max(12, width * 0.012)
  const lineWidth = Math.max(2, width * 0.0018)
  ctx.save()
  ctx.strokeStyle = 'rgba(238,255,244,.82)'
  ctx.lineWidth = lineWidth
  ctx.shadowColor = 'rgba(0,0,0,.18)'
  ctx.shadowBlur = 8
  ctx.strokeRect(margin, margin, width - margin * 2, height - margin * 2)

  ctx.beginPath()
  ctx.moveTo(width / 2, margin)
  ctx.lineTo(width / 2, height - margin)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(width / 2, height / 2, height * 0.135, 0, Math.PI * 2)
  ctx.stroke()

  ctx.beginPath()
  ctx.arc(width / 2, height / 2, Math.max(4, height * 0.009), 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255,255,255,.9)'
  ctx.fill()

  const areaWidth = width * 0.16
  const areaHeight = height * 0.46
  ctx.strokeRect(margin, (height - areaHeight) / 2, areaWidth, areaHeight)
  ctx.strokeRect(width - margin - areaWidth, (height - areaHeight) / 2, areaWidth, areaHeight)

  const goalWidth = Math.max(13, width * 0.016)
  const goalHeight = height * 0.17
  ctx.strokeRect(0, (height - goalHeight) / 2, goalWidth, goalHeight)
  ctx.strokeRect(width - goalWidth, (height - goalHeight) / 2, goalWidth, goalHeight)
  ctx.restore()

  marks.forEach(mark => {
    const x1 = mark.x1 / 100 * width
    const y1 = mark.y1 / 100 * height
    const x2 = mark.x2 / 100 * width
    const y2 = mark.y2 / 100 * height
    const color = mark.kind === 'pass'
      ? '#ffe08a'
      : mark.kind === 'run'
        ? '#6fe2ff'
        : '#f4f4ee'

    ctx.save()
    ctx.strokeStyle = color
    ctx.fillStyle = color
    ctx.lineWidth = Math.max(3, width * 0.0025)
    ctx.lineCap = 'round'
    ctx.setLineDash(mark.kind === 'run' ? [12, 9] : [])
    ctx.shadowColor = color
    ctx.shadowBlur = 10
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()

    const angle = Math.atan2(y2 - y1, x2 - x1)
    const head = Math.max(12, width * 0.014)
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.moveTo(x2, y2)
    ctx.lineTo(
      x2 - head * Math.cos(angle - Math.PI / 6),
      y2 - head * Math.sin(angle - Math.PI / 6)
    )
    ctx.lineTo(
      x2 - head * Math.cos(angle + Math.PI / 6),
      y2 - head * Math.sin(angle + Math.PI / 6)
    )
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  })

  const drawActor = (actor: Actor, side: Side) => {
    const x = actor.x / 100 * width
    const y = actor.y / 100 * height
    const radius = Math.max(18, height * 0.034)
    const gradient = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius)

    if (side === 'home') {
      gradient.addColorStop(0, '#f3d58f')
      gradient.addColorStop(0.48, '#bd9140')
      gradient.addColorStop(1, '#75501e')
    } else {
      gradient.addColorStop(0, '#ffaaa1')
      gradient.addColorStop(0.5, '#bd4545')
      gradient.addColorStop(1, '#702323')
    }

    ctx.save()
    ctx.shadowColor = 'rgba(0,0,0,.55)'
    ctx.shadowBlur = radius * 0.8
    ctx.shadowOffsetY = radius * 0.25
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = gradient
    ctx.fill()
    ctx.lineWidth = Math.max(3, radius * 0.13)
    ctx.strokeStyle = side === 'home' ? '#ffe5a2' : '#ffd0c9'
    ctx.stroke()
    ctx.shadowBlur = 0
    ctx.shadowOffsetY = 0
    ctx.beginPath()
    ctx.arc(x, y, radius * 0.72, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(22,16,8,.35)'
    ctx.lineWidth = Math.max(1, radius * 0.055)
    ctx.stroke()

    ctx.fillStyle = '#fffdf7'
    ctx.font = `900 ${Math.max(16, radius * 0.88)}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(actor.number), x, y + 1)

    const label = actor.name || 'بازیکن'
    ctx.font = `700 ${Math.max(11, height * 0.014)}px sans-serif`
    const labelWidth = Math.min(width * 0.18, ctx.measureText(label).width + 18)
    const labelY = y + radius + Math.max(13, height * 0.018)
    ctx.fillStyle = 'rgba(5,10,8,.78)'
    ctx.fillRect(x - labelWidth / 2, labelY - 10, labelWidth, Math.max(18, height * 0.025))
    ctx.fillStyle = '#f8f5e9'
    ctx.fillText(label, x, labelY)
    ctx.restore()
  }

  home.forEach(actor => drawActor(actor, 'home'))
  away.forEach(actor => drawActor(actor, 'away'))

  const bx = ball.x / 100 * width
  const by = ball.y / 100 * height
  const ballRadius = Math.max(8, height * 0.014)

  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,.6)'
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 3
  ctx.beginPath()
  ctx.arc(bx, by, ballRadius, 0, Math.PI * 2)
  const ballGradient = ctx.createRadialGradient(
    bx - ballRadius * 0.35,
    by - ballRadius * 0.4,
    1,
    bx,
    by,
    ballRadius
  )
  ballGradient.addColorStop(0, '#ffffff')
  ballGradient.addColorStop(1, '#c9d0cc')
  ctx.fillStyle = ballGradient
  ctx.fill()
  ctx.lineWidth = Math.max(2, ballRadius * 0.18)
  ctx.strokeStyle = '#252a27'
  ctx.stroke()
  ctx.restore()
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

  const selectedTactic = useMemo(
    () => tactics.find(t => t.id === selectedId),
    [tactics, selectedId]
  )

  const homePlayerIds = useMemo(
    () => new Set(home.map(actor => actor.id)),
    [home]
  )

  const availablePlayers = useMemo(
    () => players.filter(player => !homePlayerIds.has(player.id)),
    [players, homePlayerIds]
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
      if (event.currentTarget.hasPointerCapture(event.pointerId) === false) {
        event.currentTarget.setPointerCapture(event.pointerId)
      }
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

    if (home.length !== 5) {
      alert('برای ذخیره تاکتیک، باید دقیقاً ۵ بازیکن ورجا در زمین باشند.')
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

    drawScene(ctx, home, away, ball, canvas.width, canvas.height, marks)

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

            drawScene(ctx, h, a, b, canvas.width, canvas.height, marks)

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
        .xvr-tactics {
          --xt-gold: #d9b45d;
          --xt-gold-bright: #f7dfa0;
          --xt-gold-deep: #92713a;
          --xt-ink: #080a0a;
          --xt-panel: rgba(17, 19, 19, .88);
          --xt-panel-soft: rgba(255, 255, 255, .035);
          --xt-line: rgba(217, 180, 93, .17);
          --xt-text: #f2eee4;
          --xt-muted: #9b978d;
          position: relative;
          isolation: isolate;
          display: flex;
          flex-direction: column;
          gap: 18px;
          width: 100%;
          min-width: 0;
          color: var(--xt-text);
          color-scheme: dark;
          font-family: inherit;
        }
        .xvr-tactics,
        .xvr-tactics * { box-sizing: border-box; }
        .xvr-tactics::before,
        .xvr-tactics::after {
          content: "";
          position: absolute;
          z-index: -1;
          pointer-events: none;
        }
        .xvr-tactics::before {
          width: min(70vw, 620px);
          height: 360px;
          top: -90px;
          right: -90px;
          border-radius: 50%;
          background: radial-gradient(ellipse, rgba(195, 151, 65, .10), transparent 68%);
          filter: blur(28px);
        }
        .xvr-tactics::after {
          width: 340px;
          height: 300px;
          bottom: 7%;
          left: -150px;
          border-radius: 50%;
          background: radial-gradient(ellipse, rgba(37, 116, 78, .08), transparent 70%);
        }
        .xt-head {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          flex-wrap: wrap;
          padding: 20px 22px;
          overflow: hidden;
          border: 1px solid rgba(217,180,93,.22);
          border-radius: 20px;
          background:
            radial-gradient(ellipse at 92% 12%, rgba(217,180,93,.14), transparent 42%),
            linear-gradient(115deg, rgba(27,27,23,.96), rgba(13,15,15,.95) 62%, rgba(21,24,20,.94));
          box-shadow: 0 18px 48px rgba(0,0,0,.23), inset 0 1px rgba(255,255,255,.05);
        }
        .xt-head::after {
          content: "";
          position: absolute;
          top: 0;
          right: 22px;
          width: 92px;
          height: 2px;
          background: linear-gradient(90deg, transparent, #f0d28a, transparent);
          box-shadow: 0 0 18px rgba(240,210,138,.48);
        }
        .xt-title-group { min-width: 0; }
        .xt-eyebrow {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          color: #c9ad70;
          font-size: 9px;
          font-weight: 900;
          letter-spacing: 2.1px;
          line-height: 1.8;
        }
        .xt-eyebrow::before {
          content: "";
          width: 17px;
          height: 1px;
          background: linear-gradient(90deg, #e8ca83, transparent);
        }
        .xt-head h2 {
          margin: 5px 0 3px;
          color: #fff6df;
          font-size: clamp(19px, 2.2vw, 26px);
          font-weight: 950;
          line-height: 1.55;
          letter-spacing: -.5px;
        }
        .xt-head h2 em {
          color: var(--xt-gold-bright);
          font-style: normal;
          text-shadow: 0 0 22px rgba(217,180,93,.18);
        }
        .xt-head p,
        .xt-muted {
          margin: 0;
          color: var(--xt-muted);
          font-size: 11px;
          line-height: 1.95;
        }
        .xt-status-pill {
          display: inline-flex;
          align-items: center;
          gap: 9px;
          flex: 0 0 auto;
          padding: 9px 13px;
          border: 1px solid rgba(217,180,93,.2);
          border-radius: 999px;
          color: #d9c89f;
          background: rgba(217,180,93,.065);
          font-size: 10px;
          font-weight: 800;
          box-shadow: inset 0 1px rgba(255,255,255,.035);
        }
        .xt-status-pill i {
          width: 7px;
          height: 7px;
          border-radius: 50%;
          background: #c2a35f;
          box-shadow: 0 0 0 4px rgba(194,163,95,.12), 0 0 12px rgba(194,163,95,.45);
        }
        .xt-status-pill.is-live {
          color: #b9f1d5;
          border-color: rgba(93,200,145,.27);
          background: rgba(69,168,116,.09);
        }
        .xt-status-pill.is-live i {
          background: #6fd4a0;
          box-shadow: 0 0 0 4px rgba(111,212,160,.12), 0 0 13px rgba(111,212,160,.55);
          animation: xt-live-pulse 1.8s ease-in-out infinite;
        }
        @keyframes xt-live-pulse {
          50% { box-shadow: 0 0 0 7px rgba(111,212,160,.035), 0 0 17px rgba(111,212,160,.65); }
        }
        .xt-overview {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        .xt-overview-card {
          display: flex;
          align-items: center;
          gap: 11px;
          min-width: 0;
          padding: 12px 14px;
          border: 1px solid rgba(217,180,93,.12);
          border-radius: 15px;
          background: linear-gradient(145deg, rgba(26,27,25,.88), rgba(13,15,15,.82));
          box-shadow: 0 8px 22px rgba(0,0,0,.12), inset 0 1px rgba(255,255,255,.035);
        }
        .xt-overview-icon {
          display: grid;
          place-items: center;
          width: 38px;
          height: 38px;
          flex: 0 0 38px;
          border: 1px solid rgba(217,180,93,.23);
          border-radius: 12px;
          color: #f0d28c;
          background: linear-gradient(145deg, rgba(217,180,93,.15), rgba(217,180,93,.035));
          font-size: 17px;
        }
        .xt-overview-card span:last-child { display: flex; flex-direction: column; min-width: 0; gap: 2px; }
        .xt-overview-card small { color: #9c978b; font-size: 9px; white-space: nowrap; }
        .xt-overview-card strong { color: #fff1ce; font-size: 19px; font-weight: 900; line-height: 1.2; font-variant-numeric: tabular-nums; }
        .xt-overview-card strong i { margin-right: 3px; color: #8e8778; font-size: 10px; font-style: normal; font-weight: 700; }
        .xt-layout {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(285px, 330px);
          gap: 15px;
          align-items: start;
        }
        .xt-layout > div,
        .xt-side { min-width: 0; }
        .xt-side { display: flex; flex-direction: column; gap: 12px; }
        .xt-card {
          position: relative;
          min-width: 0;
          padding: 16px;
          overflow: hidden;
          border: 1px solid rgba(217,180,93,.15);
          border-radius: 17px;
          background:
            radial-gradient(ellipse at 100% 0%, rgba(217,180,93,.055), transparent 45%),
            linear-gradient(145deg, rgba(25,27,26,.94), rgba(14,16,16,.96));
          box-shadow: 0 12px 30px rgba(0,0,0,.17), inset 0 1px rgba(255,255,255,.035);
          transition: border-color .22s ease, box-shadow .22s ease, transform .22s ease;
        }
        .xt-card h3 {
          display: flex;
          align-items: center;
          gap: 9px;
          margin: 0 0 14px;
          color: #f1e5c7;
          font-size: 13px;
          font-weight: 850;
          line-height: 1.6;
        }
        .xt-card h3::before {
          content: "";
          width: 3px;
          height: 17px;
          flex: 0 0 3px;
          border-radius: 4px;
          background: linear-gradient(180deg, #f2d68f, #9c7837);
          box-shadow: 0 0 11px rgba(217,180,93,.25);
        }
        .xt-card label {
          display: block;
          margin: 0 0 7px;
          color: #b6ae9b;
          font-size: 10px;
          font-weight: 700;
        }
        .xt-card input,
        .xt-card select,
        .xt-card textarea {
          display: block;
          width: 100%;
          min-width: 0;
          margin: 0 0 11px;
          padding: 10px 11px;
          border: 1px solid rgba(217,180,93,.15);
          border-radius: 10px;
          outline: none;
          color: #f1eadb;
          background: rgba(5,7,7,.42);
          font: inherit;
          font-size: 11px;
          line-height: 1.7;
          transition: border-color .18s ease, background .18s ease, box-shadow .18s ease;
        }
        .xt-card input::placeholder,
        .xt-card textarea::placeholder { color: #716d64; }
        .xt-card input:focus,
        .xt-card select:focus,
        .xt-card textarea:focus {
          border-color: rgba(231,196,115,.63);
          background: rgba(217,180,93,.055);
          box-shadow: 0 0 0 3px rgba(217,180,93,.085);
        }
        .xt-card input:disabled,
        .xt-card select:disabled,
        .xt-card textarea:disabled { opacity: .58; cursor: not-allowed; }
        .xt-card textarea { min-height: 78px; resize: vertical; }
        .xt-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
        .xt-btn {
          position: relative;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 7px;
          min-height: 36px;
          padding: 8px 12px;
          overflow: hidden;
          border: 1px solid rgba(217,180,93,.18);
          border-radius: 10px;
          color: #e7e0d1;
          background: linear-gradient(145deg, rgba(255,255,255,.065), rgba(255,255,255,.025));
          font: inherit;
          font-size: 10px;
          font-weight: 750;
          cursor: pointer;
          transition: transform .18s ease, color .18s ease, border-color .18s ease, background .18s ease, box-shadow .18s ease;
        }
        .xt-btn::after {
          content: "";
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(110deg, transparent 20%, rgba(255,255,255,.1), transparent 80%);
          transform: translateX(125%);
          transition: transform .55s ease;
        }
        .xt-btn:disabled { opacity: .38; cursor: not-allowed; transform: none; box-shadow: none; }
        .xt-btn:focus-visible,
        .xt-frame button:focus-visible,
        .xt-actor:focus-visible {
          outline: 2px solid #f3d78f;
          outline-offset: 3px;
        }
        .xt-primary {
          border-color: rgba(255,229,166,.55);
          color: #17130a;
          background: linear-gradient(125deg, #a98239, #f0d38f 52%, #b68d43);
          box-shadow: 0 6px 18px rgba(180,137,54,.17), inset 0 1px rgba(255,255,255,.4);
          font-weight: 950;
        }
        .xt-primary:hover:not(:disabled) { color: #130f07; box-shadow: 0 9px 25px rgba(190,151,70,.28); }
        .xt-danger { color: #ffaaa3 !important; }
        .xt-tool.active {
          border-color: rgba(239,207,133,.62);
          color: #ffdf99;
          background: linear-gradient(135deg, rgba(217,180,93,.2), rgba(217,180,93,.075));
          box-shadow: inset 0 0 18px rgba(217,180,93,.06), 0 0 15px rgba(217,180,93,.07);
        }
        .xt-tools { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .xt-court-wrap {
          position: relative;
          min-width: 0;
          padding: 15px;
          overflow: hidden;
          border: 1px solid rgba(217,180,93,.2);
          border-radius: 20px;
          background:
            radial-gradient(ellipse at 50% 0%, rgba(217,180,93,.07), transparent 48%),
            linear-gradient(145deg, #121a16, #090e0c 76%);
          box-shadow: 0 18px 48px rgba(0,0,0,.24), inset 0 1px rgba(255,255,255,.045);
        }
        .xt-court-wrap::before {
          content: "";
          position: absolute;
          top: 0;
          right: 12%;
          width: 76%;
          height: 1px;
          background: linear-gradient(90deg, transparent, rgba(236,205,135,.6), transparent);
        }
        .xt-court-head {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin: 0 1px 13px;
          color: #e8e0cf;
          font-size: 11px;
        }
        .xt-court-head b { display: inline-flex; align-items: center; gap: 8px; color: #f3e5c5; font-size: 12px; }
        .xt-court-head b::before {
          content: "";
          width: 7px;
          height: 7px;
          border-radius: 2px;
          transform: rotate(45deg);
          background: #e1bd6d;
          box-shadow: 0 0 12px rgba(225,189,109,.5);
        }
        .xt-court-head > span {
          padding: 6px 10px;
          border: 1px solid rgba(255,255,255,.09);
          border-radius: 999px;
          color: #c4beaf;
          background: rgba(255,255,255,.035);
          font-size: 9px;
          white-space: nowrap;
        }
        .xt-court {
          position: relative;
          isolation: isolate;
          width: 100%;
          aspect-ratio: 16 / 9;
          min-height: 265px;
          overflow: hidden;
          border: 2px solid rgba(235,245,236,.78);
          border-radius: 12px;
          background:
            linear-gradient(90deg, rgba(255,255,255,.035) 1px, transparent 1px),
            linear-gradient(rgba(255,255,255,.025) 1px, transparent 1px),
            repeating-linear-gradient(90deg, #174b34 0%, #174b34 10%, #1c563b 10%, #1c563b 20%);
          background-size: 8.333% 100%, 100% 12.5%, 100% 100%;
          box-shadow: 0 15px 35px rgba(0,0,0,.3), inset 0 0 0 1px rgba(255,255,255,.09), inset 0 0 65px rgba(0,0,0,.2);
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
        }
        .xt-court::before {
          content: "";
          position: absolute;
          z-index: 1;
          left: 50%;
          top: 0;
          bottom: 0;
          border-left: 1px solid rgba(255,255,255,.6);
          pointer-events: none;
        }
        .xt-court::after {
          content: "";
          position: absolute;
          z-index: 1;
          width: 18%;
          aspect-ratio: 1;
          border: 1px solid rgba(255,255,255,.64);
          border-radius: 50%;
          left: 50%;
          top: 50%;
          transform: translate(-50%,-50%);
          box-shadow: 0 0 0 1px rgba(255,255,255,.035), inset 0 0 20px rgba(255,255,255,.025);
          pointer-events: none;
        }
        .xt-box {
          position: absolute;
          z-index: 1;
          top: 27.5%;
          width: 15%;
          height: 45%;
          border: 1px solid rgba(255,255,255,.62);
          background: linear-gradient(90deg, rgba(255,255,255,.045), transparent);
          pointer-events: none;
        }
        .xt-box.left { left: 0; border-left: 0; }
        .xt-box.right { right: 0; border-right: 0; transform: scaleX(-1); }
        .xt-goal {
          position: absolute;
          z-index: 2;
          top: 42%;
          width: 2%;
          height: 16%;
          border: 2px solid rgba(255,255,255,.86);
          background: rgba(255,255,255,.14);
          box-shadow: 0 0 13px rgba(255,255,255,.12);
          pointer-events: none;
        }
        .xt-goal.left { left: 0; border-left: 0; }
        .xt-goal.right { right: 0; border-right: 0; }
        .xt-court-watermark {
          position: absolute;
          z-index: 0;
          top: 50%;
          left: 50%;
          color: rgba(255,255,255,.055);
          font-size: clamp(25px, 6vw, 70px);
          font-weight: 1000;
          letter-spacing: .16em;
          transform: translate(-50%,-50%) rotate(-16deg);
          pointer-events: none;
          white-space: nowrap;
        }
        .xt-court-zone {
          position: absolute;
          z-index: 1;
          top: 10px;
          color: rgba(255,255,255,.48);
          font-size: 8px;
          font-weight: 900;
          letter-spacing: 2px;
          pointer-events: none;
        }
        .xt-court-zone-left { left: 12px; }
        .xt-court-zone-right { right: 12px; }
        .xt-actor {
          position: absolute;
          z-index: 4;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          width: 48px;
          height: 48px;
          padding: 0;
          border: 2px solid #f1d28d;
          border-radius: 50%;
          color: #fff;
          transform: translate(-50%,-50%);
          cursor: grab;
          touch-action: none;
          box-shadow: 0 5px 14px rgba(0,0,0,.55), inset 0 1px rgba(255,255,255,.35);
          transition: left .72s cubic-bezier(.2,.75,.25,1), top .72s cubic-bezier(.2,.75,.25,1), transform .2s ease, box-shadow .2s ease, filter .2s ease;
        }
        .xt-actor::before {
          content: "";
          position: absolute;
          inset: -6px;
          border: 1px solid rgba(255,255,255,.21);
          border-radius: inherit;
          opacity: .65;
          transition: inset .2s ease, opacity .2s ease;
        }
        .xt-actor::after {
          content: "";
          position: absolute;
          top: 4px;
          left: 8px;
          width: 11px;
          height: 6px;
          border-radius: 50%;
          background: rgba(255,255,255,.45);
          filter: blur(2px);
          transform: rotate(-32deg);
          pointer-events: none;
        }
        .xt-actor.home {
          border-color: #ffe6a4;
          background: radial-gradient(circle at 30% 22%, #f6dfa7, #bd9140 48%, #79551f 100%);
        }
        .xt-actor.away {
          border-color: #ffd0ca;
          background: radial-gradient(circle at 30% 22%, #ffb7ad, #bd4545 52%, #702727 100%);
        }
        .xt-actor b,
        .xt-actor small { position: relative; z-index: 1; pointer-events: none; }
        .xt-actor b { font-size: 14px; font-weight: 1000; line-height: 1.1; text-shadow: 0 1px 3px rgba(0,0,0,.45); }
        .xt-actor small {
          position: absolute;
          top: calc(100% + 7px);
          max-width: 92px;
          padding: 3px 7px;
          overflow: hidden;
          border: 1px solid rgba(255,255,255,.12);
          border-radius: 5px;
          color: #fff9e9;
          background: rgba(5,9,7,.82);
          font-size: 8px;
          font-weight: 800;
          line-height: 1.35;
          text-overflow: ellipsis;
          white-space: nowrap;
          box-shadow: 0 3px 8px rgba(0,0,0,.22);
        }
        .xt-actor.is-dragging {
          z-index: 10;
          cursor: grabbing;
          transform: translate(-50%,-50%) scale(1.14);
          transition: transform .12s ease, box-shadow .12s ease, filter .12s ease;
          filter: brightness(1.12);
          box-shadow: 0 9px 24px rgba(0,0,0,.65), 0 0 0 5px rgba(245,215,150,.13);
        }
        .xt-actor.is-dragging::before { inset: -10px; opacity: 1; }
        .xt-ball {
          position: absolute;
          z-index: 5;
          width: 18px;
          height: 18px;
          border: 2px solid #252a27;
          border-radius: 50%;
          background: radial-gradient(circle at 30% 25%, #fff, #e6e9e3 55%, #aeb8b0);
          transform: translate(-50%,-50%);
          box-shadow: 0 3px 9px rgba(0,0,0,.65), 0 0 0 4px rgba(255,255,255,.08);
          transition: left .72s linear, top .72s linear;
          pointer-events: none;
        }
        .xt-svg { position: absolute; inset: 0; z-index: 3; width: 100%; height: 100%; overflow: visible; pointer-events: none; }
        .xt-svg line { stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 1px 2px rgba(0,0,0,.4)); }
        .xt-legend {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          margin-top: 13px;
          font-size: 9px;
          color: #c8c4b8;
        }
        .xt-legend span {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 6px 9px;
          border: 1px solid rgba(255,255,255,.075);
          border-radius: 999px;
          background: rgba(255,255,255,.025);
        }
        .xt-legend span::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: #c49a48; box-shadow: 0 0 8px rgba(196,154,72,.35); }
        .xt-legend .red::before { background: #c14c4c; box-shadow: 0 0 8px rgba(193,76,76,.35); }
        .xt-legend .white::before { background: #f5f5ee; box-shadow: 0 0 8px rgba(255,255,255,.3); }
        .xt-court-wrap > .xt-muted { margin-top: 8px; padding-right: 2px; }
        .xt-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 13px; }
        .xt-section-heading h3 { margin: 0; }
        .xt-section-count {
          flex: 0 0 auto;
          padding: 5px 9px;
          border: 1px solid rgba(217,180,93,.19);
          border-radius: 999px;
          color: #e3ca91;
          background: rgba(217,180,93,.07);
          font-size: 9px;
          font-weight: 850;
        }
        .xt-frames { display: flex; flex-direction: column; gap: 7px; }
        .xt-frame {
          display: flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
          padding: 8px 9px;
          border: 1px solid rgba(255,255,255,.075);
          border-radius: 11px;
          background: linear-gradient(120deg, rgba(255,255,255,.035), rgba(255,255,255,.012));
          font-size: 10px;
          transition: border-color .18s ease, background .18s ease, transform .18s ease;
        }
        .xt-frame.active {
          border-color: rgba(224,190,111,.48);
          background: linear-gradient(115deg, rgba(217,180,93,.13), rgba(217,180,93,.045));
          box-shadow: inset 3px 0 rgba(217,180,93,.45);
        }
        .xt-frame span { flex: 1; min-width: 0; overflow: hidden; color: #ded7c8; text-overflow: ellipsis; white-space: nowrap; }
        .xt-frame button {
          display: inline-grid;
          place-items: center;
          min-width: 27px;
          min-height: 27px;
          padding: 3px 6px;
          border: 1px solid rgba(255,255,255,.08);
          border-radius: 7px;
          color: #c9bd9f;
          background: rgba(255,255,255,.035);
          font: inherit;
          font-size: 9px;
          cursor: pointer;
          transition: color .16s ease, border-color .16s ease, background .16s ease;
        }
        .xt-frame button:disabled { opacity: .3; cursor: not-allowed; }
        .xt-player-edit { display: flex; align-items: center; gap: 7px; min-width: 0; margin-bottom: 8px; padding: 6px 7px; border: 1px solid rgba(255,255,255,.065); border-radius: 10px; background: rgba(255,255,255,.025); }
        .xt-player-edit > span { min-width: 0; overflow: hidden; color: #e8dfcb; text-overflow: ellipsis; white-space: nowrap; }
        .xt-player-edit input { margin: 0; min-width: 0; padding: 7px 8px; }
        .xt-player-edit .number { width: 53px; flex: 0 0 53px; text-align: center; }
        .xt-player-edit .xt-btn { min-width: 29px; min-height: 29px; padding: 4px 7px; }
        .xt-status { display: flex; align-items: center; gap: 7px; margin: 10px 0 0; color: #e3c47f; font-size: 10px; font-weight: 800; }
        .xt-status::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: #e4bd68; box-shadow: 0 0 9px rgba(228,189,104,.5); }
        .xt-court-wrap .xt-actions { margin-top: 2px; }
        @media (hover: hover) and (pointer: fine) {
          .xt-card:hover { border-color: rgba(217,180,93,.24); box-shadow: 0 15px 34px rgba(0,0,0,.2), inset 0 1px rgba(255,255,255,.04); }
          .xt-btn:not(:disabled):hover { transform: translateY(-2px); border-color: rgba(231,198,126,.42); color: #fff0c9; background: rgba(217,180,93,.09); }
          .xt-btn:not(:disabled):hover::after { transform: translateX(-125%); }
          .xt-primary:not(:disabled):hover { color: #17130a; background: linear-gradient(125deg, #c09a4d, #ffe2a0 52%, #c49b4d); }
          .xt-actor:not(.is-dragging):hover { z-index: 8; transform: translate(-50%,-50%) scale(1.1); filter: brightness(1.1); }
          .xt-actor:not(.is-dragging):hover::before { inset: -9px; opacity: 1; }
          .xt-frame:not(.active):hover { border-color: rgba(217,180,93,.22); background: rgba(217,180,93,.045); }
          .xt-frame button:not(:disabled):hover { color: #ffe3a0; border-color: rgba(217,180,93,.36); background: rgba(217,180,93,.1); }
        }
        @media (max-width: 1100px) {
          .xt-layout { grid-template-columns: minmax(0,1fr) 300px; gap: 12px; }
          .xt-court-wrap { padding: 12px; }
          .xt-actor { width: 43px; height: 43px; }
        }
        @media (max-width: 850px) {
          .xt-layout { grid-template-columns: minmax(0,1fr); }
          .xt-side { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); align-items: start; }
          .xt-side > .xt-card:last-child { grid-column: 1 / -1; }
          .xt-overview { grid-template-columns: repeat(4,minmax(0,1fr)); }
        }
        @media (max-width: 600px) {
          .xvr-tactics { gap: 12px; }
          .xt-head { padding: 16px; border-radius: 16px; }
          .xt-head p { font-size: 10px; }
          .xt-status-pill { padding: 7px 10px; font-size: 9px; }
          .xt-overview { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; }
          .xt-overview-card { padding: 10px; gap: 9px; }
          .xt-overview-icon { width: 34px; height: 34px; flex-basis: 34px; }
          .xt-court-wrap { padding: 9px; border-radius: 15px; }
          .xt-court { min-height: 220px; border-radius: 9px; }
          .xt-court-head { margin-bottom: 9px; }
          .xt-actor { width: 35px; height: 35px; border-width: 1.5px; }
          .xt-actor b { font-size: 11px; }
          .xt-actor small { top: calc(100% + 5px); max-width: 72px; padding: 2px 5px; font-size: 7px; }
          .xt-ball { width: 14px; height: 14px; }
          .xt-side { grid-template-columns: minmax(0,1fr); }
          .xt-side > .xt-card:last-child { grid-column: auto; }
          .xt-card { padding: 14px; }
        }
        @media (max-width: 390px) {
          .xt-head { align-items: flex-start; }
          .xt-status-pill { margin-top: 4px; }
          .xt-overview-card { padding: 9px; }
          .xt-overview-card strong { font-size: 17px; }
          .xt-court { min-height: 190px; }
          .xt-actor { width: 30px; height: 30px; }
          .xt-actor b { font-size: 10px; }
          .xt-actor small { max-width: 58px; font-size: 6px; }
          .xt-frame { gap: 4px; padding: 6px; }
          .xt-frame button { min-width: 24px; min-height: 24px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .xvr-tactics *,
          .xvr-tactics *::before,
          .xvr-tactics *::after {
            animation-duration: .01ms !important;
            animation-iteration-count: 1 !important;
            scroll-behavior: auto !important;
            transition-duration: .01ms !important;
          }
        }
        @media (prefers-contrast: more) {
          .xt-card,
          .xt-court-wrap,
          .xt-overview-card,
          .xt-btn { border-color: rgba(255,225,155,.45); }
          .xt-muted { color: #c3bdaf; }
        }
        @supports not (backdrop-filter: blur(1px)) {
          .xt-card,
          .xt-court-wrap,
          .xt-overview-card { background-color: #141715; }
        }
      `}</style>

      <header className="xt-head">
        <div className="xt-title-group">
          <span className="xt-eyebrow">VERJA PERFORMANCE LAB · XVR TACTICAL ENGINE</span>
          <h2>استودیوی حرفه‌ای <em>تاکتیک</em></h2>
          <p>طراحی دو تیم، گردش توپ، اجرای سناریو و خروجی ویدئویی حرفه‌ای</p>
        </div>
        <span className={`xt-status-pill ${playing ? 'is-live' : ''}`}>
          <i />
          {playing ? 'در حال اجرای سناریو' : readOnly ? 'حالت مشاهده' : 'آماده طراحی'}
        </span>
      </header>

      <div className="xt-overview" aria-label="خلاصه تاکتیک">
        <div className="xt-overview-card">
          <span className="xt-overview-icon">⚽</span>
          <span><small>بازیکنان ورجا</small><strong>{home.length}<i>/۵</i></strong></span>
        </div>
        <div className="xt-overview-card">
          <span className="xt-overview-icon">🛡</span>
          <span><small>بازیکنان حریف</small><strong>{away.length}<i>/۵</i></strong></span>
        </div>
        <div className="xt-overview-card">
          <span className="xt-overview-icon">▤</span>
          <span><small>مراحل سناریو</small><strong>{frames.length}</strong></span>
        </div>
        <div className="xt-overview-card">
          <span className="xt-overview-icon">⌘</span>
          <span><small>آرایش فعلی</small><strong>{formation}</strong></span>
        </div>
      </div>

      <div className="xt-layout">
        <div>
          <div className="xt-court-wrap">
            <div className="xt-court-head">
              <b>زمین تاکتیکی ورجا</b>
              <span>TACTICAL BOARD · {home.length} در برابر {away.length}</span>
            </div>

            <div
              ref={courtRef}
              className="xt-court"
              onPointerDown={handleCourtDown}
              onPointerMove={handleCourtMove}
              onPointerUp={handleCourtUp}
              onPointerCancel={handleCourtUp}
            >
              <div className="xt-court-watermark">VERJA</div>
              <span className="xt-court-zone xt-court-zone-left">ATTACK ZONE</span>
              <span className="xt-court-zone xt-court-zone-right">BUILD UP</span>
              <div className="xt-box left" />
              <div className="xt-box right" />
              <div className="xt-goal left" />
              <div className="xt-goal right" />

              <svg className="xt-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <defs>
                  <marker id="xt-marker-pass" markerWidth="4" markerHeight="4" refX="3.2" refY="2" orient="auto">
                    <path d="M0 0 L4 2 L0 4 Z" fill="#ffe08a" />
                  </marker>
                  <marker id="xt-marker-run" markerWidth="4" markerHeight="4" refX="3.2" refY="2" orient="auto">
                    <path d="M0 0 L4 2 L0 4 Z" fill="#6fe2ff" />
                  </marker>
                  <marker id="xt-marker-line" markerWidth="4" markerHeight="4" refX="3.2" refY="2" orient="auto">
                    <path d="M0 0 L4 2 L0 4 Z" fill="#f4f4ee" />
                  </marker>
                </defs>
                {marks.map(m => (
                  <g key={m.id}>
                    <line
                      x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2}
                      stroke={m.kind === 'pass' ? '#ffe08a' : m.kind === 'run' ? '#6fe2ff' : '#f4f4ee'}
                      strokeWidth=".85"
                      strokeDasharray={m.kind === 'run' ? '2 1.5' : undefined}
                      markerEnd={`url(#xt-marker-${m.kind})`}
                    />
                  </g>
                ))}
                {drawingStart && drawingEnd && (
                  <line
                    x1={drawingStart.x} y1={drawingStart.y}
                    x2={drawingEnd.x} y2={drawingEnd.y}
                    stroke="#fff" strokeWidth=".9" strokeDasharray="2 1"
                    strokeLinecap="round"
                  />
                )}
              </svg>

              {allActors.map(actor => (
                <button
                  key={actor.id}
                  type="button"
                  className={`xt-actor ${actor.side} ${drag?.id === actor.id ? 'is-dragging' : ''}`}
                  style={{ left: `${actor.x}%`, top: `${actor.y}%` }}
                  title={actor.name}
                  aria-label={`${actor.name}، شماره ${actor.number}`}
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
                  : tool === 'erase' ? 'برای حذف مسیرها، روی نقطه نزدیک به ابتدای مسیر کلیک کن.' : 'برای ترسیم مسیر، روی زمین بکش و در نقطه مقصد رها کن.'}
            </p>
          </div>

          <div className="xt-card" style={{ marginTop: 12 }}>
            <div className="xt-section-heading">
              <h3>تایم‌لاین اجرای تاکتیک</h3>
              <span className="xt-section-count">{frames.length} مرحله ثبت‌شده</span>
            </div>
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
                  aria-pressed={tool === t.id}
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
