-- Optional Market migration. Keep contact data out of list and order responses.
begin;
create or replace function commerce_lab.market_chat_customer_profile(p_thread uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare w uuid; r text; profile jsonb;
begin
  select wid,role into w,r from commerce_lab.account_identity();
  if r is distinct from 'admin' then
    raise exception 'Inbox administrator required' using errcode='42501';
  end if;
  select jsonb_build_object('buyer_name',t.buyer_name,'created_at',t.created_at,
    'last_message_at',t.last_message_at,'masked_email',
    case when u.email_confirmed_at is not null and position('@' in u.email)>1
      then left(u.email,1)||'***@'||split_part(u.email,'@',2) end)
  into profile from commerce_lab.chat_threads t join auth.users u on u.id=t.buyer_id
  where t.workspace=w and t.id=p_thread;
  if not found then raise exception 'Conversation unavailable' using errcode='42501'; end if;
  return profile;
end $$;
create or replace function public.market_chat_customer_profile(p_thread uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select commerce_lab.market_chat_customer_profile(p_thread)
$$;
revoke all on function commerce_lab.market_chat_customer_profile(uuid),
 public.market_chat_customer_profile(uuid) from public,anon,authenticated;
grant execute on function commerce_lab.market_chat_customer_profile(uuid),
 public.market_chat_customer_profile(uuid) to authenticated;
commit;
