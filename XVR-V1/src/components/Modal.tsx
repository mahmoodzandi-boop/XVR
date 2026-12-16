
import {
  useEffect,
  useId,
  useRef,
  type ReactNode,
  type MouseEvent
} from 'react'
import Icon from './Icons'

interface ModalProps {
  title: string
  onClose: () => void
  children: ReactNode
  size?: 'small' | 'medium' | 'large'
  closeOnBackdrop?: boolean
  showCloseButton?: boolean
  className?: string
}

export default function Modal({
  title,
  onClose,
  children,
  size = 'medium',
  closeOnBackdrop = true,
  showCloseButton = true,
  className = ''
}: ModalProps) {
  const titleId = useId()
  const modalRef = useRef<HTMLElement>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    modalRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }

      if (event.key === 'Tab' && modalRef.current) {
        const items = modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )

        if (!items.length) {
          event.preventDefault()
          modalRef.current.focus()
          return
        }

        const first = items[0]
        const last = items[items.length - 1]

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  const handleBackdrop = (event: MouseEvent<HTMLDivElement>) => {
    if (closeOnBackdrop && event.target === event.currentTarget) {
      onClose()
    }
  }

  return (
    <div
      className="xvr-modal-backdrop"
      onMouseDown={handleBackdrop}
    >
      <section
        ref={modalRef}
        className={`xvr-modal xvr-modal-${size} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="xvr-modal-glow" />

        <header className="xvr-modal-header">
          <div className="xvr-modal-heading">
            <span className="xvr-modal-symbol">♛</span>
            <div>
              <span className="xvr-modal-eyebrow">VERJA FUTSAL CLUB</span>
              <h3 id={titleId}>{title}</h3>
            </div>
          </div>

          {showCloseButton && (
            <button
              type="button"
              className="xvr-modal-close"
              onClick={onClose}
              aria-label="بستن پنجره"
            >
              <Icon name="close" size={19} />
            </button>
          )}
        </header>

        <div className="xvr-modal-divider">
          <span />
        </div>

        <div className="xvr-modal-body">
          {children}
        </div>

        <footer className="xvr-modal-footer">
          <span> XVR <i /> VERJA </span>
          <span className="xvr-modal-footer-mark">EXCELLENCE IN MOTION</span>
        </footer>
      </section>
    </div>
  )
}
