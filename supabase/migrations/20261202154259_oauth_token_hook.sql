-- Single sign on for Bambuddy (docs/setup-bambuddy-sso.md). Supabase's OAuth server issues
-- Bambuddy's tokens once someone approves at /admin/oauth/authorize. That approval is a plain
-- Supabase Auth call made with the user's own session, so anyone with a Supabase session could
-- make it without the page. This hook is the check Supabase itself runs: it refuses tokens for
-- an OAuth client (Bambuddy) unless the email belongs to a person on the People page whose
-- role opens Bambuddy. Site sign ins are left alone.
--
-- Turn it on in the Supabase Dashboard: Authentication > Hooks > Customize Access Token,
-- Postgres function public.custom_access_token_hook.

-- Whether the person with this email may use Bambuddy (the argument is not called email: a
-- column of that name would win over it inside the query): their People entry has a role with
-- every permission or with bambuddy.use. The same rule /admin/oauth/authorize checks, so the
-- page never approves a sign in this hook would refuse.
create or replace function public.can_use_bambuddy(target_email text)
returns boolean
language sql
stable
set search_path = ''
as $$
	select exists (
		select 1
		from public.people p
		join public.roles r on r.id = p.role_id
		where lower(p.email) = lower(btrim(target_email))
			and (
				r.all_permissions
				or exists (
					select 1 from public.role_permissions rp
					where rp.role_id = r.id and rp.permission = 'bambuddy.use'
				)
			)
	);
$$;
--> statement-breakpoint
-- Supabase calls this before it issues any access token, with the token's claims in
-- event->'claims'. Tokens for an OAuth client carry claims.client_id; site sign ins don't, and
-- get their event back unchanged (reading a jsonb key never raises, so nothing here can fail
-- them). For a client token: the event unchanged when the email may use Bambuddy, otherwise
-- (and on any error) an error object, which makes Supabase refuse the token with a 403.
create or replace function public.custom_access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
	if event->'claims'->>'client_id' is null then
		return event;
	end if;

	begin
		if public.can_use_bambuddy(event->'claims'->>'email') then
			return event;
		end if;
	exception when others then
		raise warning 'custom_access_token_hook: % (%)', sqlerrm, sqlstate;
	end;

	return jsonb_build_object(
		'error', jsonb_build_object('http_code', 403, 'message', 'Bambuddy is for EIC members.')
	);
end;
$$;
--> statement-breakpoint
-- Only Supabase Auth may call them. Functions are executable by PUBLIC unless revoked.
revoke execute on function public.can_use_bambuddy(text) from public, anon, authenticated;
--> statement-breakpoint
revoke execute on function public.custom_access_token_hook(jsonb) from public, anon, authenticated;
--> statement-breakpoint
-- supabase_auth_admin is the role Supabase Auth runs hooks as. It exists on Supabase but not
-- in the local stand-in (scripts/local-db.sh), where this grants nothing.
do $$
begin
	if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
		grant usage on schema public to supabase_auth_admin;
		grant execute on function public.custom_access_token_hook(jsonb) to supabase_auth_admin;
	end if;
end
$$;
