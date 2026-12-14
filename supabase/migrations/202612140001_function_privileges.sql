begin;

-- Supabase grants EXECUTE on every function created in public to anon and authenticated by
-- default, so "revoke ... from public" alone leaves both API roles able to call it over the
-- Data API. Each role has to be named.

-- Worker only: claiming returns recipients and consumes delivery attempts.
revoke execute on function public.claim_email_jobs() from public, anon, authenticated;

-- Signed-in RPCs. Each already rejects a missing session itself; anon no longer reaches them.
revoke execute on function
 public.accept_shelter_invitation(uuid),
 public.cancel_support_pledge(uuid),
 public.import_animals(uuid,jsonb),
 public.manage_animal(uuid,text),
 public.moderate_animal(uuid,text,text),
 public.moderate_shelter_review(uuid,text,text),
 public.my_shelters(),
 public.pledge_support(uuid,uuid,bigint,text),
 public.record_support_receipt(uuid,uuid,bigint,text,uuid),
 public.reply_shelter_review(uuid,text),
 public.reply_to_application(uuid,uuid,text),
 public.report_shelter_review(uuid,text),
 public.reschedule_visit(uuid,timestamptz),
 public.retry_document_email(uuid),
 public.revoke_document_share(uuid),
 public.save_animal_details(uuid,jsonb),
 public.search_shelter_requests(uuid,text,text,text,integer,boolean,text,integer),
 public.share_animal_documents(uuid,uuid,uuid[],integer),
 public.shelter_delivery_status(uuid),
 public.shelter_metrics(uuid),
 public.start_individual_listing(text,text),
 public.submit_adoption(uuid,jsonb,text),
 public.submit_verified_shelter_review(uuid,integer,text),
 public.transition_adoption(uuid,text,text),
 public.void_support_receipt(uuid,text),
 public.withdraw_adoption(uuid)
from public, anon;

-- Trigger functions are never called directly, and a trigger fires without EXECUTE on its function.
revoke execute on function
 public.handle_new_user(),
 public.bump_conversa_updated_at(),
 public.mark_animal_adopted(),
 public.notify_pedido_status()
from public, anon, authenticated;

-- A revoke that removes nothing only warns. Fail instead of leaving the queue reachable.
do $$ begin
 if has_function_privilege('anon','public.claim_email_jobs()','execute')
  or has_function_privilege('authenticated','public.claim_email_jobs()','execute') then
  raise exception 'claim_email_jobs() is still executable by an API role';
 end if;
end $$;

commit;
