
import { memo, useEffect, useState } from 'react'
import Icon from './Icons'

type Trend = 'up' | 'down' | 'neutral'

interface StatCardProps {
  label: string
  value: string | number
  sub: string
  icon: string
  trend?: Trend
  trendLabel?: string
  accent?: 'gold' | 'green' | 'blue' | 'red'
  delay?: number
  className?: string
}

function StatCard({
  label,
  value,
  sub,
  icon,
  trend,
  trendLabel,
  accent = 'gold',
  delay = 0,
  className = ''
}: StatCardProps) {
  const [visible, setVisible] = useState(false)
  const [displayValue, setDisplayValue] = useState<string | number>(
    typeof value === 'number' ? 0 : value
  )

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), Math.max(0, delay))
    return () => window.clearTimeout(timer)
  }, [delay])

  useEffect(() => {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      setDisplayValue(value)
      return
    }

    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches

    if (reduceMotion) {
      setDisplayValue(value)
      return
    }

    let frame = 0
    let lastPaint = 0
    const duration = 850
    const startedAt = performance.now()
    const decimalPlaces = Math.min(
      (value.toString().split('.')[1] || '').length,
      4
    )

    const animate = (now: number) => {
      const progress = Math.min((now - startedAt) / duration, 1)
      const easedProgress = 1 - Math.pow(1 - progress, 3)
      const nextValue = value * easedProgress

      if (now - lastPaint >= 50 || progress === 1) {
        lastPaint = now
        setDisplayValue(
          progress === 1
            ? value
            : Number(nextValue.toFixed(decimalPlaces))
        )
      }

      if (progress < 1) {
        frame = window.requestAnimationFrame(animate)
      }
    }

    frame = window.requestAnimationFrame(animate)
    return () => window.cancelAnimationFrame(frame)
  }, [value])

  const trendIcon =
    trend === 'up' ? 'trending-up' :
    trend === 'down' ? 'trending-down' :
    'minus'

  const cardClassName = [
    'xvr-stat-card',
    `accent-${accent}`,
    visible ? 'is-visible' : '',
    className
  ].filter(Boolean).join(' ')

  return (
    <article
      className={cardClassName}
      data-accent={accent}
      aria-label={`${label}: ${value}. ${sub}`}
    >
      <div className="xvr-stat-top">
        <span className="xvr-stat-label">{label}</span>

        <span className="xvr-stat-icon" aria-hidden="true">
          <Icon name={icon} size={21} />
        </span>
      </div>

      <div className="xvr-stat-value">
        <strong>{displayValue}</strong>
        <span className="xvr-stat-decoration" aria-hidden="true" />
      </div>

      <div className="xvr-stat-bottom">
        <small>{sub}</small>

        {trend && trendLabel && (
          <span className={`xvr-stat-trend trend-${trend}`}>
            <Icon name={trendIcon} size={13} />
            {trendLabel}
          </span>
        )}
      </div>

      <span className="xvr-stat-watermark" aria-hidden="true">
        <Icon name={icon} size={75} />
      </span>
    </article>
  )
}

export default memo(StatCard)
