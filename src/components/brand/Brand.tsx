import { clsx } from 'clsx'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * The Titra mark: a T that is a vial, with its stopper, its glass and what is left in it, tilted
 * as when a dose is drawn. The same numbers draw the icons and the launch screens
 * (scripts/brand.py).
 */
export function BrandMark({
  className,
  motion,
}: {
  className?: string
  /** The vial fills once (`in`), or goes up and down while something loads. */
  motion?: 'in' | 'loading' | undefined
}) {
  const glass = useId()
  return (
    <svg viewBox="106 108 300 304" className={clsx('w-auto shrink-0', className)} aria-hidden>
      <clipPath id={glass}>
        <path d="M206 202h100v170a40 40 0 0 1-40 40h-20a40 40 0 0 1-40-40z" />
      </clipPath>
      <rect x="106" y="108" width="300" height="70" rx="16" fill="var(--ink)" />
      <g clipPath={`url(#${glass})`}>
        <path d="M206 202h100v210H206z" fill="var(--brand-glass)" />
        <path
          d="M206 316l100-54v260H206z"
          fill="var(--signal)"
          className={motion && `level-${motion}`}
        />
      </g>
    </svg>
  )
}

/** The name, drawn: straight ends, and the dot of the i cut like the level in the vial. */
export function Wordmark({ className }: { className?: string }) {
  const { t } = useTranslation()
  return (
    <svg
      viewBox="0 0 259 100"
      className={clsx('w-auto shrink-0', className)}
      fill="var(--ink)"
      role="img"
      aria-label={t('app.name')}
    >
      <path d="M0 4h66v16H41v80H25V20H0z" />
      <path d="M69 40h16v60H69z" />
      <path d="M69 14l16-8v18l-16 8z" fill="var(--signal)" />
      <path d="M105 20h16v20h20v16h-20v24a4 4 0 0 0 4 4h16v16h-16a20 20 0 0 1-20-20V56h-8V40h8z" />
      <path d="M151 40h16v7a34 34 0 0 1 18-7h6v16h-6a18 18 0 0 0-18 18v26h-16z" />
      <path
        fillRule="evenodd"
        d="M229 40h30v60h-30a30 30 0 0 1 0-60zM229 56a14 14 0 1 0 14 14 14 14 0 0 0-14-14z"
      />
    </svg>
  )
}

/** The mark over the name: the screens where the app introduces itself, and the launch. */
export function BrandHero({
  motion,
  tagline = false,
}: {
  motion?: 'in' | 'loading' | undefined
  /** What the app is, under its name: there the name is the title of the screen. */
  tagline?: boolean
}) {
  const { t } = useTranslation()
  const Name = tagline ? 'h1' : 'div'
  return (
    <div className="flex flex-col items-center text-center">
      <BrandMark className="h-[92px] [@media(max-height:480px)]:h-14" motion={motion} />
      <Name className="mt-7 [@media(max-height:480px)]:mt-4">
        <Wordmark className="h-8" />
      </Name>
      {tagline && <p className="mt-3 text-[15px] text-muted">{t('app.tagline')}</p>}
    </div>
  )
}

/** In a row: the top of Hoy and of the set-up. */
export function BrandRow({ className }: { className?: string }) {
  return (
    <span className={clsx('flex items-center gap-2.5', className)}>
      <BrandMark className="h-[30px]" />
      <Wordmark className="h-[26px]" />
    </span>
  )
}
