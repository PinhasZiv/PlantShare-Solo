-- PlantShare עבר ל-HouseHero: מעכשיו האתר הישן לקריאה בלבד.
-- PlantShare has moved into HouseHero (its Plants tab), so this schema is
-- closed to writes for the transition and the old site is read-only.
--
-- People can still sign in and look; every insert, update, delete and every
-- action function is refused. Writes are closed before the final copy into
-- HouseHero, so no watering can land here after it.
--
-- migrate.yml re-runs every file in order on each push, and 0001 schedules
-- the evening reminder again, so this file also unschedules it: HouseHero
-- sends the plant reminder from now on. Safe to run again.
--
-- To reopen (rollback), grant the same rights back as 0003_api_access.sql does
-- and re-run 0001's cron.schedule.

revoke insert, update, delete on all tables in schema plantshare from authenticated;

alter default privileges in schema plantshare
  revoke insert, update, delete on tables from authenticated;

revoke execute on function plantshare.mark_watered from authenticated;
revoke execute on function plantshare.undo_last_watering from authenticated;
revoke execute on function plantshare.create_space from authenticated;
revoke execute on function plantshare.join_space_by_code from authenticated;
revoke execute on function plantshare.leave_space from authenticated;
revoke execute on function plantshare.regenerate_invite_code from authenticated;

do $$
begin
  if exists (select 1 from cron.job where jobname = 'plantshare-reminders') then
    perform cron.unschedule('plantshare-reminders');
  end if;
end;
$$;
