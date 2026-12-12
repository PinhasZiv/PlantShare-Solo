-- PlantShare - ניהול חברים בידי מנהל המרחב. בטוח להריץ שוב - גם ביחד עם
-- שאר הקבצים וגם לבד.
-- מוסיף למה שכבר יצרו 0001_init.sql ו-0002_snooze.sql.
--
-- הסרת חבר עצמה לא צריכה פונקציה: מדיניות space_members_delete כבר מתירה
-- למנהל למחוק כל שורה במרחב שלו. כאן רק מה שחסר סביבה.

-- קוד הזמנה שדלף, או של מי שהוסר, עבד עד עכשיו לתמיד. רק המנהל יכול להחליף
-- אותו: הקוד הוא מה שמכניס כל אחד למרחב.
create or replace function plantshare.regenerate_invite_code(p_space uuid)
returns plantshare.spaces language plpgsql security definer set search_path = plantshare as $$
declare
  result plantshare.spaces;
begin
  if not plantshare.is_owner(p_space) then
    raise exception 'not_owner' using errcode = '42501';
  end if;

  update plantshare.spaces set invite_code = plantshare.generate_invite_code()
  where id = p_space
  returning * into result;

  return result;
end;
$$;

revoke execute on function plantshare.regenerate_invite_code(uuid) from public, anon;
grant execute on function plantshare.regenerate_invite_code(uuid) to authenticated, service_role;

-- מי שיצא מהמרחב או הוסר ממנו לא אמור לקבל עוד תזכורות על הצמחים שבו.
-- התזכורת הערבית כבר בודקת חברות, אבל השליחה מחדש של השהיה שפגה
-- (plantshare-send-reminders) לא - ולכן השהיה שנשארה הייתה שולחת לו עוד
-- תזכורת אחת. מוחקים אותה ברגע שהוא יוצא.
create or replace function plantshare.clear_departed_member_snoozes()
returns trigger language plpgsql security definer set search_path = plantshare as $$
begin
  delete from plantshare.plant_snoozes s
  using plantshare.plants p
  where s.plant_id = p.id
    and p.space_id = old.space_id
    and s.user_id = old.user_id;
  return old;
end;
$$;

revoke execute on function plantshare.clear_departed_member_snoozes() from public, anon, authenticated;

create or replace trigger space_members_clear_snoozes_on_leave
  after delete on plantshare.space_members
  for each row execute function plantshare.clear_departed_member_snoozes();

do $$
begin
  raise notice '✅ ניהול החברים במרחב מוכן.';
end $$;
