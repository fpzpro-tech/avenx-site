-- AVENX : validation des défis communauté après la fin du défi.
-- Avant, un défi réussi pendant sa fenêtre (ex. 500 XP atteints au jour 10 sur 14)
-- ne pouvait plus être validé une fois la fenêtre + 1 jour passée : la base répondait « expired »
-- et rien ne se passait à l'écran. Désormais :
--   * la progression ne compte que ce qui s'est passé entre l'inscription et la fin du défi ;
--   * un objectif atteint dans cette fenêtre se valide à tout moment ;
--   * « expired » n'est renvoyé que si l'objectif n'a pas été atteint à temps.

create or replace function public.avenx_claim_community_challenge(p_challenge_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_uid uuid := auth.uid();
  v_ch public.community_challenges%rowtype;
  v_part public.community_challenge_participants%rowtype;
  v_progress int := 0;
  v_gain int := 0;
  v_ends timestamptz;
  v_total int;
  v_label text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'not_authenticated');
  end if;
  select * into v_ch from public.community_challenges where id = p_challenge_id and active = true;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'unknown_challenge');
  end if;
  select * into v_part from public.community_challenge_participants where challenge_id = p_challenge_id and user_id = v_uid;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_joined');
  end if;
  -- Fenêtre propre à l'athlète : de son inscription à inscription + durée du défi.
  v_ends := v_part.joined_at + make_interval(days => coalesce(v_ch.duration_days, 14));

  if v_ch.category = 'xp' then
    select coalesce(sum(xp_amount), 0) into v_progress from public.xp_events
     where user_id = v_uid and created_at >= v_part.joined_at and created_at <= v_ends and source <> 'challenge_completed';
  elsif v_ch.category = 'workout' then
    select count(*) into v_progress from public.xp_events
     where user_id = v_uid and source = 'workout_completed' and created_at >= v_part.joined_at and created_at <= v_ends;
  elsif v_ch.category = 'streak' then
    select coalesce(current_streak, 0) into v_progress from public.user_progress where user_id = v_uid;
  elsif v_ch.category = 'spot' then
    select count(distinct sid) into v_progress from (
      select spot_id as sid from public.spot_checkins
       where user_id = v_uid and created_at >= v_part.joined_at and created_at <= v_ends
      union
      select metadata->>'spot_id' from public.xp_events
       where user_id = v_uid and source = 'workout_completed' and created_at >= v_part.joined_at and created_at <= v_ends
         and coalesce(metadata->>'spot_id', '') <> ''
    ) s;
  elsif v_ch.category = 'skills' then
    select case
             when v_ch.template_key = 'skill_dip' then (coalesce(max_dips, 0) >= 1)::int
             when v_ch.template_key = 'skill_pullup' then (coalesce(max_pullups, 0) >= 1)::int
             when v_ch.template_key = 'skill_frog_stand' then (coalesce(plank_seconds, 0) >= 45)::int
             else 0 end
      into v_progress from public.user_profile where user_id = v_uid;
  end if;
  v_progress := coalesce(v_progress, 0);

  if v_progress < v_ch.target_value then
    update public.community_challenge_participants set progress = least(v_progress, v_ch.target_value)
     where id = v_part.id and progress < least(v_progress, v_ch.target_value);
    if now() > v_ends then
      return jsonb_build_object('ok', false, 'reason', 'expired', 'progress', v_progress, 'target', v_ch.target_value);
    end if;
    return jsonb_build_object('ok', false, 'reason', 'not_done', 'progress', v_progress, 'target', v_ch.target_value);
  end if;

  if coalesce(v_ch.reward_xp, 0) > 0 then
    begin
      insert into public.xp_events (user_id, source, source_id, xp_amount, metadata)
      values (v_uid, 'challenge_completed', 'community_challenge:' || p_challenge_id || ':reward:0', least(v_ch.reward_xp, 500),
              jsonb_build_object('challenge_id', p_challenge_id, 'reward_index', 0, 'scope', 'community', 'server', true));
      v_gain := least(v_ch.reward_xp, 500);
    exception when unique_violation then
      null; -- déjà touchée (autre appareil)
    end;
  end if;

  update public.community_challenge_participants
     set progress = v_ch.target_value, completed_at = coalesce(completed_at, now())
   where id = v_part.id;

  if v_gain > 0 then
    insert into public.user_progress (user_id, xp_total) values (v_uid, v_gain)
    on conflict (user_id) do update set xp_total = coalesce(public.user_progress.xp_total, 0) + v_gain
    returning xp_total into v_total;
    update public.public_profiles set total_xp = v_total where user_id = v_uid;
    v_label := coalesce(nullif(trim((select username from public.public_profiles where user_id = v_uid)), ''),
                        public.avenx_lb_public_label(v_uid), 'Athlète AVENX');
    insert into public.community_challenge_events (challenge_id, user_id, kind, actor_public_label, progress_snapshot)
    values (p_challenge_id, v_uid, 'challenge_completed', v_label, v_progress);
  end if;

  return jsonb_build_object('ok', true, 'xp', v_gain, 'duplicate', v_gain = 0, 'xp_total', v_total);
end;
$$;

revoke all on function public.avenx_claim_community_challenge(uuid) from public, anon;
grant execute on function public.avenx_claim_community_challenge(uuid) to authenticated;
