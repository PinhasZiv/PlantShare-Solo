import { expect, test } from '@playwright/test'
import { installSupabaseMock, makeFakeDb, seedSession } from './support/mockSupabase'

// PlantShare moved into HouseHero; the old site says so on every screen.

test('the moved notice points to HouseHero, in Hebrew', async ({ page }) => {
  await seedSession(page)
  await page.addInitScript(() => window.localStorage.setItem('plantshare.language', 'he'))
  await installSupabaseMock(page, makeFakeDb())
  await page.goto('/')

  const banner = page.getByRole('status', { name: 'PlantShare עבר ל-HouseHero' })
  await expect(banner).toBeVisible()
  await expect(banner.getByRole('link', { name: 'מעבר ל-HouseHero' })).toHaveAttribute(
    'href',
    'https://pinhasziv.github.io/HouseHero/',
  )

  await page.getByRole('button', { name: 'הגדרות', exact: true }).click()
  await expect(banner).toBeVisible()
})

test('the moved notice reads in English too', async ({ page }) => {
  await seedSession(page)
  await page.addInitScript(() => window.localStorage.setItem('plantshare.language', 'en'))
  const db = makeFakeDb()
  db.profile.language = 'en'
  await installSupabaseMock(page, db)
  await page.goto('/')

  await expect(page.getByRole('status', { name: 'PlantShare has moved to HouseHero' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Go to HouseHero' })).toBeVisible()
})
