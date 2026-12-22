import { clsx } from 'clsx'
import { useEffect, useState, type ReactNode } from 'react'
import { Button } from './Button'

/** Room a floating button takes above the dock: the toast with an undo stacks over it. */
const CLEARANCE = '56px'

/** Reading down the page: true past the first screenful, false on going back up. */
function useReading() {
  const [reading, setReading] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      // Small moves are the finger resting, not a change of direction.
      if (Math.abs(y - last) < 12) return
      setReading(y > last && y > 80)
      last = y
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return reading
}

/**
 * The action of a screen, floating above the dock within thumb reach (the Registro
 * "Registrar"). While the list is read it shrinks to its icon, so it covers no rows. The undo
 * toast sits above it (it reads `--float-clearance`), so neither covers the other.
 */
export function FloatingAction({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
}) {
  const reading = useReading()
  useEffect(() => {
    const root = document.documentElement
    root.style.setProperty('--float-clearance', CLEARANCE)
    return () => {
      root.style.removeProperty('--float-clearance')
    }
  }, [])
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(max(env(safe-area-inset-bottom),10px)+86px)] z-30">
      <div className="mx-auto flex max-w-2xl justify-end px-4">
        <Button
          aria-label={label}
          className="pointer-events-auto gap-0! shadow-xl"
          onClick={onClick}
        >
          {icon}
          <span
            className={clsx(
              'grid transition-[grid-template-columns,opacity] duration-200 ease-out',
              reading ? 'grid-cols-[0fr] opacity-0' : 'grid-cols-[1fr]',
            )}
          >
            <span className="overflow-hidden whitespace-nowrap">
              <span className="pl-2">{label}</span>
            </span>
          </span>
        </Button>
      </div>
    </div>
  )
}
