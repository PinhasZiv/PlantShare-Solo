import { t } from './i18n'
import { supabase } from './supabase'
import type {
  Member,
  Plant,
  PlantSnooze,
  Profile,
  Space,
  WateringEvent,
  WateringHistoryEntry,
} from './types'

// Thin wrappers over the queries the screens need. Errors are thrown rather
// than returned so callers can use one try/catch per user action, and RLS does
// the access control - none of these functions filter by user themselves.

export async function fetchProfile(userId: string): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single()
  if (error) throw error
  return data as Profile
}

export async function updateProfile(userId: string, patch: Partial<Profile>): Promise<Profile> {
  const { data, error } = await supabase
    .from('profiles')
    .update(patch)
    .eq('id', userId)
    .select()
    .single()
  if (error) throw error
  return data as Profile
}

/**
 * Everyone the signed-in user shares a space with, plus themselves. RLS decides
 * the set; the app just needs the names to say "watered by Dana".
 */
export async function fetchPeople(): Promise<Pick<Profile, 'id' | 'display_name' | 'avatar_url' | 'email'>[]> {
  const { data, error } = await supabase.from('profiles').select('id, display_name, avatar_url, email')
  if (error) throw error
  return data ?? []
}

export async function fetchSpaces(): Promise<Space[]> {
  const { data, error } = await supabase.from('spaces').select('*').order('created_at')
  if (error) throw error
  return (data ?? []) as Space[]
}

export async function createSpace(name: string): Promise<Space> {
  const { data, error } = await supabase.rpc('create_space', { p_name: name }).single()
  if (error) throw error
  return data as Space
}

export async function joinSpace(code: string): Promise<Space> {
  const { data, error } = await supabase
    .rpc('join_space_by_code', { p_code: code.trim().toUpperCase() })
    .single()
  if (error) {
    // מסד הנתונים זורק קוד יבש; כאן הוא הופך למשהו קריא.
    throw new Error(
      error.message.includes('no_such_code') ? t().errors.noSuchCode : error.message,
    )
  }
  return data as Space
}

export async function leaveSpace(spaceId: string): Promise<void> {
  const { error } = await supabase.rpc('leave_space', { p_space: spaceId })
  if (error) {
    throw new Error(
      error.message.includes('last_owner') ? t().errors.lastOwner : error.message,
    )
  }
}

/** מנהל בלבד - RLS מתירה למנהל להסיר כל חבר במרחב שלו. */
export async function removeMember(spaceId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('space_members')
    .delete()
    .eq('space_id', spaceId)
    .eq('user_id', userId)
  if (error) throw error
}

/** מנהל בלבד - הקוד הישן מפסיק לעבוד ברגע שזה חוזר. */
export async function regenerateInviteCode(spaceId: string): Promise<Space> {
  const { data, error } = await supabase
    .rpc('regenerate_invite_code', { p_space: spaceId })
    .single()
  if (error) throw error
  return data as Space
}

export async function renameSpace(spaceId: string, name: string): Promise<void> {
  const { error } = await supabase.from('spaces').update({ name }).eq('id', spaceId)
  if (error) throw error
}

export async function deleteSpace(spaceId: string): Promise<void> {
  const { error } = await supabase.from('spaces').delete().eq('id', spaceId)
  if (error) throw error
}

export async function fetchMembers(spaceId: string): Promise<Member[]> {
  const { data, error } = await supabase
    .from('space_members')
    .select('space_id, user_id, role, joined_at, profile:profiles(id, display_name, avatar_url, email)')
    .eq('space_id', spaceId)
    .order('joined_at')
  if (error) throw error
  return (data ?? []) as unknown as Member[]
}

export async function fetchPlants(spaceId: string): Promise<Plant[]> {
  const { data, error } = await supabase
    .from('plants')
    .select('*')
    .eq('space_id', spaceId)
    .order('next_due_date')
  if (error) throw error
  return (data ?? []) as Plant[]
}

/** Every plant across every space the user belongs to, for the Tonight view. */
export async function fetchAllPlants(): Promise<Plant[]> {
  const { data, error } = await supabase.from('plants').select('*').order('next_due_date')
  if (error) throw error
  return (data ?? []) as Plant[]
}

export interface NewPlant {
  spaceId: string
  name: string
  periodDays: number
  firstDueDate: string
  notes?: string
}

export async function createPlant(plant: NewPlant, userId: string): Promise<Plant> {
  const { data, error } = await supabase
    .from('plants')
    .insert({
      space_id: plant.spaceId,
      name: plant.name.trim(),
      period_days: plant.periodDays,
      next_due_date: plant.firstDueDate,
      notes: plant.notes?.trim() || null,
      created_by: userId,
    })
    .select()
    .single()
  if (error) throw error
  return data as Plant
}

export async function updatePlant(plantId: string, patch: Partial<Plant>): Promise<Plant> {
  const { data, error } = await supabase
    .from('plants')
    .update(patch)
    .eq('id', plantId)
    .select()
    .single()
  if (error) throw error
  return data as Plant
}

export async function deletePlant(plantId: string): Promise<void> {
  const { error } = await supabase.from('plants').delete().eq('id', plantId)
  if (error) throw error
}

/**
 * Marks a plant watered today and starts its next period. There is no due-date
 * check here on purpose - anyone in the space can water a plant early, which
 * is exactly the "I can see it needs water right now" case.
 */
export async function markWatered(plantId: string, today: string): Promise<WateringEvent> {
  const { data, error } = await supabase
    .rpc('mark_watered', { p_plant: plantId, p_today: today })
    .single()
  if (error) throw error
  return data as WateringEvent
}

/**
 * Reverses a plant's most recent watering and returns the restored plant row.
 * The database - not this function - is what actually enforces that only the
 * person who watered it can undo it; a rejection here surfaces as the
 * `not_your_watering` message from the RPC.
 */
export async function unwaterPlant(plantId: string): Promise<Plant> {
  const { data, error } = await supabase.rpc('undo_last_watering', { p_plant: plantId }).single()
  if (error) {
    throw new Error(
      error.message.includes('not_your_watering') ? t().errors.notYourWatering : error.message,
    )
  }
  return data as Plant
}

/** Every plant this person has personally snoozed, watered or not. */
export async function fetchSnoozes(userId: string): Promise<Pick<PlantSnooze, 'plant_id' | 'snoozed_until'>[]> {
  const { data, error } = await supabase
    .from('plant_snoozes')
    .select('plant_id, snoozed_until')
    .eq('user_id', userId)
  if (error) throw error
  return data ?? []
}

/**
 * Defers this one person's reminder for one plant until `until`. Personal,
 * not shared: it never touches the plant row, so anyone else in the space
 * still sees it as due and still gets their own reminder on schedule.
 * Safe to call again on an already-snoozed plant - it just replaces the time.
 */
export async function snoozePlant(plantId: string, userId: string, until: string): Promise<void> {
  const { error } = await supabase
    .from('plant_snoozes')
    .upsert(
      { plant_id: plantId, user_id: userId, snoozed_until: until },
      { onConflict: 'plant_id,user_id' },
    )
  if (error) throw error
}

/** Ends a snooze early - the plant goes straight back to Late/Due. */
export async function cancelSnooze(plantId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from('plant_snoozes')
    .delete()
    .eq('plant_id', plantId)
    .eq('user_id', userId)
  if (error) throw error
}

/** Every watering in a space with the due date it settled, newest first -
 *  what the household's streak is counted from (see lib/streak.ts). */
export async function fetchSpaceWaterings(
  spaceId: string,
): Promise<{ plant_id: string; watered_on: string; prev_next_due_date: string }[]> {
  const { data, error } = await supabase
    .from('watering_events')
    .select('plant_id, watered_on, prev_next_due_date')
    .eq('space_id', spaceId)
    .order('watered_on', { ascending: false })
    .limit(1000)
  if (error) throw error
  return data ?? []
}

/** Recent waterings for a plant, newest first. */
/** Enough waterings for a daily plant's last sixty days (see lib/history.ts);
 *  the history list itself shows only the newest of them. */
export async function fetchHistory(plantId: string, limit = 100): Promise<WateringHistoryEntry[]> {
  const { data, error } = await supabase
    .from('watering_events')
    .select('id, watered_on, user_id, created_at, prev_next_due_date')
    .eq('plant_id', plantId)
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []) as WateringHistoryEntry[]
}
