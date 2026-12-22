import { useTranslation } from 'react-i18next'
import { BrandHero } from '../brand/Brand'
import { Button } from '../ui/Button'

export function Splash({ error }: { error?: string }) {
  const { t } = useTranslation()
  return (
    <div className="grid min-h-dvh place-items-center px-6">
      <div className="flex flex-col items-center gap-4 text-center">
        {/* The vial goes up and down while it loads: no spinner needed. */}
        <div {...(error ? null : { role: 'status', 'aria-label': t('common.loading') })}>
          <BrandHero motion={error ? undefined : 'loading'} />
        </div>
        {error && (
          <>
            <p className="max-w-xs text-[13px] text-danger">{error}</p>
            <Button variant="secondary" onClick={() => window.location.reload()}>
              {t('common.retry')}
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
