import { useI18n } from '../lib/i18n'

// PlantShare now lives inside HouseHero, as its Plants tab. This site stays
// open read-only for the transition (the database refuses every write since
// 0005_read_only.sql), so the first thing on the screen says where to go.
export const HOUSEHERO_URL = 'https://pinhasziv.github.io/HouseHero/'

export function MovedBanner() {
  const { t } = useI18n()
  return (
    <section className="moved-banner" role="status" aria-label={t.moved.title}>
      <strong>{t.moved.title}</strong>
      <p>{t.moved.body}</p>
      <a className="btn btn-primary" href={HOUSEHERO_URL}>
        {t.moved.link}
      </a>
    </section>
  )
}
