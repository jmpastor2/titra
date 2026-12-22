import { TriangleAlert } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useRouteError } from 'react-router-dom'
import { Button } from '../ui/Button'

/** A screen that broke while drawing, in its place: what is safe, and the two ways out. */
export function ScreenError() {
  const { t } = useTranslation()
  const error = useRouteError()
  return (
    <div role="alert" className="grid min-h-[70dvh] place-items-center text-center">
      <div className="flex max-w-xs flex-col items-center gap-3">
        <TriangleAlert className="size-8 text-warn" aria-hidden />
        <h1 className="text-[20px] font-bold leading-tight tracking-tight">
          {t('app.screenError.title')}
        </h1>
        <p className="text-[14px] leading-snug text-ink-2">{t('app.screenError.hint')}</p>
        <Button onClick={() => window.location.reload()}>{t('app.screenError.reload')}</Button>
        {/* A plain address change: the router itself may be what is stuck. */}
        <a
          href="#/"
          onClick={() => setTimeout(() => window.location.reload())}
          className="tap-link text-[13.5px] font-semibold text-signal"
        >
          {t('app.screenError.home')}
        </a>
        <p className="break-words text-[11.5px] text-muted">
          {error instanceof Error ? error.message : String(error)}
        </p>
      </div>
    </div>
  )
}
