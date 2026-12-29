-- Candidate only: not deployed. Atomic verified-admin guard for native inbox replies.
begin;
create function commerce_lab.controller_native_chat_send(p_thread uuid,p_text text,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare w uuid;r text;u uuid;receipt jsonb;
begin
 select wid,role,uid into w,r,u from commerce_lab.account_identity();
 if r is distinct from 'admin' then raise exception 'Inbox administrator required' using errcode='42501';end if;
 perform 1 from commerce_lab.account_admins where user_id=u for key share;
 if not found then raise exception 'Inbox administrator required' using errcode='42501';end if;
 if p_thread is null or not exists(select 1 from commerce_lab.chat_threads where id=p_thread and workspace=w) then raise exception 'Conversation unavailable' using errcode='42501';end if;
 receipt:=commerce_lab.market_chat_send(p_thread,p_text,p_key);
 if receipt->>'sender_role' is distinct from 'admin' or receipt->>'thread_id' is distinct from p_thread::text then raise exception 'Admin receipt mismatch' using errcode='42501';end if;
 return receipt;
end $$;
create function public.controller_native_chat_send(p_thread uuid,p_text text,p_key uuid) returns jsonb
language sql security invoker set search_path='' as $$select commerce_lab.controller_native_chat_send(p_thread,p_text,p_key)$$;
revoke all on function commerce_lab.controller_native_chat_send(uuid,text,uuid),public.controller_native_chat_send(uuid,text,uuid) from public,anon,authenticated;
grant execute on function commerce_lab.controller_native_chat_send(uuid,text,uuid),public.controller_native_chat_send(uuid,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
