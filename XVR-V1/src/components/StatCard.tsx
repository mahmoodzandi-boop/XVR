
import { useEffect, useState } from 'react'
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

export default function StatCard({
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

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), delay)
    return () => window.clearTimeout(timer)
  }, [delay])

  const trendIcon =
    trend === 'up' ? 'trending-up' :
    trend === 'down' ? 'trending-down' :
    'minus'

  return (
    <article
      className={`xvr-stat-card accent-${accent} ${visible ? 'is-visible' : ''} ${className}`}
    >
      <div className="xvr-stat-top">
        <span className="xvr-stat-label">{label}</span>

        <span className="xvr-stat-icon">
          <Icon name={icon} size={21} />
        </span>
      </div>

      <div className="xvr-stat-value">
        <strong>{value}</strong>
        <span className="xvr-stat-decoration" />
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

      <span className="xvr-stat-watermark">
        <Icon name={icon} size={75} />
      </span>
    </article>
  )
}
