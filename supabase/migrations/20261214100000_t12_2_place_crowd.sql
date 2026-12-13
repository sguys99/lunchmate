-- T12.2 모두의 지도 집계: 저장, 단골, 이번 주 (docs/specs/T12.md 2장, D-49)
--
-- 1. public.profiles.crowd_opt_out(새 열, 기본 false): 내 저장과 방문을 모두의 지도 숫자에서 뺀다. 본인만 고친다.
-- 2. private.place_crowd(새 테이블): place_id별 하루 스냅숏. 카카오 값은 place_id뿐(CLAUDE.md 7장).
--    Data API에 노출되지 않는 private 스키마, RLS 켜고 정책 없음 = 사용자 역할은 아무것도 못 한다.
-- 3. public.refresh_place_crowd(p_place_ids)(새 함수): 스냅숏을 다시 만든다. service_role(그리고 소유자 postgres)만.
--    p_place_ids가 null이면 전체, 아니면 그 곳만 다시 만든다(RLS 테스트가 테스트 전용 place_id만 건드리게).
--    pg_cron 등록(하루 1회 KST 05:00)은 여기서 하지 않는다. 시행일 뒤 G12(T12.13)에서 새 마이그레이션으로 한다.
-- 4. public.place_stats: 반환 열에 saves, regulars, week_visitors를 더한다(스냅숏을 그대로 읽음, 3 미만은 null).
--    반환 열이 바뀌어 함수를 지우고 다시 만든다(데이터 변화 없음, 같은 트랜잭션). 권한은 전과 같다(비로그인 포함).
--
-- 셀 계정: 가입 1일 이상(profiles.created_at) + visited 기록 1건 이상 + crowd_opt_out 아님 + 정지 계정 아님. 부풀리기 방지.
-- k-익명: 각 값이 3 미만이면 null(0도 내보내지 않음). 세 값이 모두 null인 곳은 행을 만들지 않는다.
-- 날짜 판정은 KST(private.kst_today(), visits.visited_on은 KST 날짜).
--
-- 파괴적 변경 없음(열, 테이블, 함수 추가와 place_stats 교체).

-- ─────────────────────────────────────────────────────────────
-- 1. profiles: 집계 제외(opt-out)
-- ─────────────────────────────────────────────────────────────
alter table public.profiles
  add column crowd_opt_out boolean not null default false;

comment on column public.profiles.crowd_opt_out is
  '내 즐겨찾기와 방문을 모두의 지도 익명 숫자(place_crowd)에서 뺀다. 다음 스냅숏부터 반영 (T12.2)';

-- 기존 "profiles: 본인 수정" 정책(본인 행만)에 열 권한만 더한다
grant update (crowd_opt_out) on table public.profiles to authenticated;

-- ─────────────────────────────────────────────────────────────
-- 2. private.place_crowd: 하루 스냅숏
-- ─────────────────────────────────────────────────────────────
create table private.place_crowd (
  place_id      text primary key,
  saves         int,
  regulars      int,
  week_visitors int,
  refreshed_at  timestamptz not null default now(),

  constraint place_crowd_place_id_format check (place_id ~ '^[0-9]{1,20}$'),
  -- 3 미만은 저장하지 않는다(k-익명)
  constraint place_crowd_k_anon check (
    (saves is null or saves >= 3)
    and (regulars is null or regulars >= 3)
    and (week_visitors is null or week_visitors >= 3)
  )
);

comment on table private.place_crowd is
  '모두의 지도 익명 집계 스냅숏(저장, 단골, 이번 주). 3명 미만은 null. refresh_place_crowd만 쓰고 place_stats만 읽는다 (T12.2)';

alter table private.place_crowd enable row level security;
revoke all on table private.place_crowd from public, anon, authenticated;
grant all on table private.place_crowd to service_role;

-- ─────────────────────────────────────────────────────────────
-- 3. refresh_place_crowd: 스냅숏 다시 만들기 (service_role 전용)
-- ─────────────────────────────────────────────────────────────
create or replace function public.refresh_place_crowd(p_place_ids text[] default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := private.kst_today();
  v_rows int;
begin
  delete from private.place_crowd as c
   where p_place_ids is null or c.place_id = any (p_place_ids);

  insert into private.place_crowd (place_id, saves, regulars, week_visitors, refreshed_at)
  with eligible as (
    select p.user_id
      from public.profiles as p
     where p.created_at <= now() - interval '1 day'
       and not p.crowd_opt_out
       and p.status = 'active'
       and exists (
         select 1 from public.visits as v
          where v.user_id = p.user_id and v.status = 'visited'
       )
  ),
  fav as (
    select f.place_id, count(distinct f.user_id)::int as n
      from public.favorites as f
      join eligible as el on el.user_id = f.user_id
     where p_place_ids is null or f.place_id = any (p_place_ids)
     group by f.place_id
  ),
  -- 사용자, 곳별: 최근 90일(오늘 포함) 다녀온 서로 다른 날 수, 최근 7일(오늘 포함) 다녀왔는지
  per_user as (
    select v.place_id,
           count(distinct v.visited_on) as days,
           bool_or(v.visited_on > v_today - 7) as this_week
      from public.visits as v
      join eligible as el on el.user_id = v.user_id
     where v.status = 'visited'
       and v.visited_on > v_today - 90
       and v.visited_on <= v_today
       and (p_place_ids is null or v.place_id = any (p_place_ids))
     group by v.user_id, v.place_id
  ),
  vis as (
    select pu.place_id,
           count(*) filter (where pu.days >= 2)::int as regulars,
           count(*) filter (where pu.this_week)::int as week_visitors
      from per_user as pu
     group by pu.place_id
  ),
  merged as (
    select coalesce(fav.place_id, vis.place_id) as place_id,
           case when fav.n >= 3 then fav.n end as saves,
           case when vis.regulars >= 3 then vis.regulars end as regulars,
           case when vis.week_visitors >= 3 then vis.week_visitors end as week_visitors
      from fav
      full join vis on vis.place_id = fav.place_id
  )
  select m.place_id, m.saves, m.regulars, m.week_visitors, now()
    from merged as m
   where m.saves is not null or m.regulars is not null or m.week_visitors is not null;

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

comment on function public.refresh_place_crowd(text[]) is
  '모두의 지도 스냅숏 갱신(T12.2). p_place_ids null = 전체(G12에서 pg_cron 하루 1회), 값이 있으면 그 곳만(RLS 테스트). 만든 행 수를 돌려준다. service_role 전용';

revoke all on function public.refresh_place_crowd(text[]) from public, anon, authenticated;
grant execute on function public.refresh_place_crowd(text[]) to service_role;

-- ─────────────────────────────────────────────────────────────
-- 4. place_stats: saves, regulars, week_visitors 열 추가 (본문은 20261104100000과 같고 crowd만 더함)
-- ─────────────────────────────────────────────────────────────
drop function public.place_stats(text[]);

create or replace function public.place_stats(p_place_ids text[])
returns table (
  place_id         text,
  price_count      int,
  price_median     int,
  price_points     int[],
  thumbs_up        int,
  thumbs_down      int,
  top_tags         jsonb,
  closed_reports   int,
  closed           boolean,
  wait_level       text,
  wait_reported_at timestamptz,
  wait_minutes_ago int,
  deal_count       int,
  closed_today     int,
  saves            int,
  regulars         int,
  week_visitors    int
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_today date := private.kst_today();
  -- 이번 끼니가 시작된 시각(KST 0시 또는 15시). "오늘 쉬어요"는 이 시각 뒤 제보만 센다(D-40, 점심 15시, 저녁 자정까지 유효)
  v_meal_start timestamptz := (
    v_today::timestamp
    + case when extract(hour from (now() at time zone 'Asia/Seoul')) < 15
           then interval '0 hours' else interval '15 hours' end
  ) at time zone 'Asia/Seoul';
begin
  if p_place_ids is null or cardinality(p_place_ids) = 0 then
    return;
  end if;
  if cardinality(p_place_ids) > 60 then
    raise exception 'place_stats_too_many_ids'
      using errcode = 'check_violation',
            hint = '한 번에 60곳까지 조회할 수 있습니다';
  end if;

  return query
  with ids as (
    select distinct i as pid
      from unnest(p_place_ids) as i
     where i ~ '^[0-9]{1,20}$'
  ),
  visible as (
    select r.user_id, r.place_id as pid, r.rating, r.price_krw, r.tags, r.created_at
      from public.reviews as r
     where r.place_id in (select pid from ids)
       and r.hidden_at is null
  ),
  latest_rating as (
    select distinct on (v.user_id, v.pid) v.pid, v.rating
      from visible as v
     order by v.user_id, v.pid, v.created_at desc
  ),
  latest_price as (
    select distinct on (v.user_id, v.pid) v.pid, v.price_krw
      from visible as v
     where v.price_krw is not null
     order by v.user_id, v.pid, v.created_at desc
  ),
  latest_tags as (
    select distinct on (v.user_id, v.pid) v.pid, v.tags
      from visible as v
     where cardinality(v.tags) > 0
     order by v.user_id, v.pid, v.created_at desc
  ),
  thumbs as (
    select lr.pid,
           count(*) filter (where lr.rating = 'up')::int   as up,
           count(*) filter (where lr.rating = 'down')::int as down
      from latest_rating as lr
     group by lr.pid
  ),
  prices as (
    select lp.pid,
           count(*)::int as n,
           (round(percentile_cont(0.5) within group (order by lp.price_krw) / 100.0) * 100)::int as median,
           array_agg(lp.price_krw order by lp.price_krw) as points
      from latest_price as lp
     group by lp.pid
  ),
  tag_counts as (
    select lt.pid, t.tag, count(*)::int as n
      from latest_tags as lt
      cross join lateral unnest(lt.tags) as t(tag)
     group by lt.pid, t.tag
  ),
  tag_ranked as (
    select tc.pid, tc.tag, tc.n,
           row_number() over (partition by tc.pid order by tc.n desc, tc.tag) as rn
      from tag_counts as tc
  ),
  tags_top as (
    select tr.pid,
           jsonb_agg(jsonb_build_object('tag', tr.tag, 'count', tr.n) order by tr.rn) as tags
      from tag_ranked as tr
     where tr.rn <= 5
     group by tr.pid
  ),
  decisions as (
    select pm.place_id as pid, pm.closed_status, pm.decided_at
      from public.place_moderation as pm
     where pm.place_id in (select pid from ids)
  ),
  closed_counts as (
    select pr.place_id as pid, count(distinct pr.user_id)::int as n
      from public.place_reports as pr
      left join decisions as dc on dc.pid = pr.place_id
     where pr.place_id in (select pid from ids)
       and pr.kind = 'closed'
       and coalesce(pr.detail ->> 'closed', '') <> 'today'
       and (dc.closed_status is distinct from 'dismissed' or pr.created_at > dc.decided_at)
     group by pr.place_id
  ),
  waits as (
    select distinct on (w.place_id) w.place_id as pid, w.level, w.created_at
      from public.wait_reports as w
     where w.place_id in (select pid from ids)
       and w.created_at > now() - interval '30 minutes'
     order by w.place_id, w.created_at desc
  ),
  today_closed as (
    select pr.place_id as pid, count(distinct pr.user_id)::int as n
      from public.place_reports as pr
     where pr.place_id in (select pid from ids)
       and pr.kind = 'closed'
       and pr.detail ->> 'closed' = 'today'
       and pr.created_at >= v_meal_start
     group by pr.place_id
  ),
  deals as (
    select d.place_id as pid, count(*)::int as n
      from public.place_deals as d
     where d.place_id in (select pid from ids)
       and d.status = 'active'
       and d.starts_on <= v_today
       and d.ends_on >= v_today
     group by d.place_id
  ),
  crowd as (
    select pc.place_id as pid, pc.saves, pc.regulars, pc.week_visitors
      from private.place_crowd as pc
     where pc.place_id in (select pid from ids)
  )
  select ids.pid,
         coalesce(prices.n, 0),
         prices.median,
         coalesce(prices.points, '{}'::int[]),
         coalesce(thumbs.up, 0),
         coalesce(thumbs.down, 0),
         coalesce(tags_top.tags, '[]'::jsonb),
         coalesce(closed_counts.n, 0),
         coalesce(closed_counts.n, 0) >= 3 or coalesce(decisions.closed_status = 'confirmed', false),
         waits.level,
         waits.created_at,
         case when waits.created_at is null then null
              else greatest(0, floor(extract(epoch from (now() - waits.created_at)) / 60))::int end,
         coalesce(deals.n, 0),
         coalesce(today_closed.n, 0),
         crowd.saves,
         crowd.regulars,
         crowd.week_visitors
    from ids
    left join prices        on prices.pid = ids.pid
    left join thumbs        on thumbs.pid = ids.pid
    left join tags_top      on tags_top.pid = ids.pid
    left join decisions     on decisions.pid = ids.pid
    left join closed_counts on closed_counts.pid = ids.pid
    left join waits         on waits.pid = ids.pid
    left join deals         on deals.pid = ids.pid
    left join today_closed  on today_closed.pid = ids.pid
    left join crowd         on crowd.pid = ids.pid;
end;
$$;

comment on function public.place_stats is
  '식당별 익명 집계: 가격 중앙값과 값 목록, 👍/👎, 태그 상위 5, 폐업 제보 수(관리자 결정 반영), 30분 안 웨이팅 1건, 할인 수, 이번 끼니 "오늘 쉬어요" 제보 수, 하루 스냅숏 저장/단골/이번 주(3 미만 null). 글과 작성자 없음 (T6.6, T8.5, T9.18, T12.2, AC-FB-2)';

revoke all on function public.place_stats(text[]) from public;
grant execute on function public.place_stats(text[]) to anon, authenticated, service_role;
