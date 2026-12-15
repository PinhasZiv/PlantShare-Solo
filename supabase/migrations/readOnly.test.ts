import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// 0005 closes PlantShare to writes after the move into HouseHero. These
// checks pin down what it has to do, since it only ever runs against the
// live database.

const here = import.meta.dirname ?? __dirname
const sql = readFileSync(join(here, '0005_read_only.sql'), 'utf8')
const code = sql
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n')

describe('0005_read_only.sql', () => {
  it('takes insert, update and delete away from signed-in people on every table', () => {
    expect(code).toMatch(/revoke insert, update, delete on all tables in schema plantshare from authenticated;/)
    expect(code).toMatch(/alter default privileges in schema plantshare\s+revoke insert, update, delete on tables from authenticated;/)
  })

  it('leaves reading alone', () => {
    expect(code).not.toMatch(/revoke[^;]*select/i)
    expect(code).not.toMatch(/revoke all/i)
  })

  it.each(['mark_watered', 'undo_last_watering', 'create_space', 'join_space_by_code', 'leave_space', 'regenerate_invite_code'])(
    'refuses the action function %s',
    (name) => {
      expect(code).toContain(`revoke execute on function plantshare.${name} from authenticated;`)
    },
  )

  it('keeps the helpers that the read rules depend on', () => {
    for (const name of ['is_member', 'is_owner', 'shares_space_with', 'handle_new_user']) {
      expect(code).not.toContain(`plantshare.${name}`)
    }
  })

  it('unschedules the evening reminder, after 0001 schedules it again on each run', () => {
    expect(code).toMatch(/cron\.unschedule\('plantshare-reminders'\)/)
    expect(code).toMatch(/if exists \(select 1 from cron\.job where jobname = 'plantshare-reminders'\)/)
  })

  it('runs last, so a re-run of the earlier files cannot reopen writes', () => {
    const names = readdirSync(here).filter((n) => /^\d{4}_.*\.sql$/.test(n)).sort()
    expect(names[names.length - 1]).toBe('0005_read_only.sql')
  })
})
