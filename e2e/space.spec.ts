import { expect, test } from '@playwright/test'
import { installSupabaseMock, makeFakeDb, seedSession, type FakeDb } from './support/mockSupabase'

async function seed(page: import('@playwright/test').Page, db: FakeDb) {
  await seedSession(page)
  await page.addInitScript(() => window.localStorage.setItem('plantshare.language', 'he'))
  await installSupabaseMock(page, db)
}

const DANA = { id: '33333333-3333-4333-8333-333333333333', display_name: 'דנה כהן', avatar_url: null, email: 'dana@example.com' }

async function openSpace(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.getByRole('button', { name: 'מרחב', exact: true }).click()
}

test.describe('managing a space as its owner', () => {
  test('removing a member takes them out of the list', async ({ page }) => {
    const db = makeFakeDb({ otherPeople: [DANA] })
    await seed(page, db)
    await openSpace(page)
    await expect(page.locator('.member-list li')).toHaveCount(2)

    await page.getByRole('button', { name: 'הסרת דנה כהן מהמרחב' }).click()
    await page.locator('.sheet').getByRole('button', { name: 'הסרה' }).click()

    await expect(page.getByText('דנה כהן הוסר/ה מהמרחב.')).toBeVisible()
    await expect(page.locator('.member-list li')).toHaveCount(1)
    expect(db.otherPeople).toHaveLength(0)
  })

  test('cancelling the removal keeps the member', async ({ page }) => {
    const db = makeFakeDb({ otherPeople: [DANA] })
    await seed(page, db)
    await openSpace(page)

    await page.getByRole('button', { name: 'הסרת דנה כהן מהמרחב' }).click()
    await page.locator('.sheet').getByRole('button', { name: 'ביטול' }).click()

    await expect(page.locator('.member-list li')).toHaveCount(2)
    expect(db.otherPeople).toHaveLength(1)
  })

  test('the owner has no remove button next to themselves', async ({ page }) => {
    const db = makeFakeDb({ otherPeople: [DANA] })
    await seed(page, db)
    await openSpace(page)
    await expect(page.getByRole('button', { name: /^הסרת .* מהמרחב$/ })).toHaveCount(1)
    await expect(page.getByRole('button', { name: 'הסרת Test Person מהמרחב' })).toHaveCount(0)
  })

  test('creating a new invite code replaces the old one', async ({ page }) => {
    const db = makeFakeDb({})
    await seed(page, db)
    await openSpace(page)
    await expect(page.locator('.invite-code')).toHaveText('ABC123')

    await page.getByRole('button', { name: 'יצירת קוד חדש' }).click()
    await page.locator('.sheet').getByRole('button', { name: 'יצירת קוד חדש' }).click()

    const newCode = db.spaces[0].invite_code
    expect(newCode).not.toBe('ABC123')
    await expect(page.locator('.invite-code')).toHaveText(newCode)
    await expect(page.getByText(`הקוד החדש: ${newCode}`)).toBeVisible()
  })
})

test('a regular member sees neither the new-code nor the remove buttons', async ({ page }) => {
  const db = makeFakeDb({ otherPeople: [DANA], selfRole: 'member' })
  await seed(page, db)
  await openSpace(page)
  await expect(page.locator('.member-list li')).toHaveCount(2)
  await expect(page.getByRole('button', { name: /^הסרת .* מהמרחב$/ })).toHaveCount(0)
  await expect(page.locator('.invite-code')).toBeVisible()
  await expect(page.getByRole('button', { name: 'יצירת קוד חדש' })).toHaveCount(0)
})
