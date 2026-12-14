-- Centro de controlo: agentes propõem, um administrador aprova, código executa.
-- Princípios:
--  * Nenhum agente recebe a service_role. O worker do PC fala com a API da app, que só
--    chama as funções estreitas abaixo.
--  * Tudo o que sai da plataforma passa por uma proposta. A autonomia de cada tipo nunca
--    pode exceder o máximo fixado aqui, em migração, e não por um clique.
--  * Cada função revoga explicitamente anon e authenticated, porque o Supabase concede
--    EXECUTE por omissão a esses papéis em funções novas do schema public.
begin;

create table public.control_state (
 id boolean primary key default true check (id),
 paused boolean not null default false,
 paused_reason text check (length(paused_reason) <= 300),
 updated_by uuid references public.profiles(id) on delete set null,
 updated_at timestamptz not null default now()
);
insert into public.control_state(id) values (true);

create table public.control_kinds (
 kind text primary key check (kind ~ '^[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$'),
 -- manual: um humano publica fora da plataforma e marca como feito; email: o executor envia.
 channel text not null check (channel in ('manual','email')),
 handlers text[] not null check (cardinality(handlers) > 0 and handlers <@ array['server','worker']),
 handler text not null,
 max_autonomy text not null check (max_autonomy in ('off','approve','auto')),
 autonomy text not null default 'off' check (autonomy in ('off','approve','auto')),
 -- Máximo de execuções automáticas (envios) por 24 horas.
 daily_limit integer not null default 20 check (daily_limit between 0 and 500),
 updated_by uuid references public.profiles(id) on delete set null,
 updated_at timestamptz not null default now(),
 check (handler = any(handlers)),
 check (channel <> 'manual' or max_autonomy <> 'auto'),
 check (array_position(array['off','approve','auto'], autonomy) <= array_position(array['off','approve','auto'], max_autonomy))
);
insert into public.control_kinds(kind,channel,handlers,handler,max_autonomy,autonomy) values
 ('social.new_animal','manual',array['server','worker'],'server','approve','approve'),
 ('contact.reply','email',array['worker'],'worker','approve','off');

create table public.control_tasks (
 id uuid primary key default gen_random_uuid(),
 kind text not null references public.control_kinds(kind),
 subject_type text not null check (subject_type in ('animal','contact_request')),
 subject_id uuid not null,
 status text not null default 'queued' check (status in ('queued','claimed','done','failed','cancelled')),
 attempts integer not null default 0 check (attempts >= 0),
 available_at timestamptz not null default now(),
 claimed_at timestamptz,
 claimed_by text check (length(claimed_by) <= 80),
 last_error text check (length(last_error) <= 500),
 dedupe_key text not null unique,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index control_tasks_queue on public.control_tasks(kind, available_at) where status in ('queued','claimed');
create index control_tasks_status on public.control_tasks(status, updated_at);

create table public.control_proposals (
 id uuid primary key default gen_random_uuid(),
 task_id uuid not null unique references public.control_tasks(id) on delete cascade,
 kind text not null references public.control_kinds(kind),
 subject_type text not null,
 subject_id uuid not null,
 title text not null check (length(title) between 1 and 200),
 body text not null check (length(body) between 1 and 10000),
 original_title text check (length(original_title) <= 200),
 original_body text check (length(original_body) <= 10000),
 details jsonb not null default '{}' check (jsonb_typeof(details) = 'object' and length(details::text) <= 4000),
 status text not null default 'pending' check (status in ('pending','approved','rejected','executing','executed','failed','cancelled')),
 author_type text not null check (author_type in ('agent','system')),
 author text not null check (length(author) between 1 and 80),
 model text check (length(model) <= 80),
 reviewed_by uuid references public.profiles(id) on delete set null,
 reviewed_at timestamptz,
 review_note text check (length(review_note) <= 1000),
 edited boolean not null default false,
 auto_approved boolean not null default false,
 attempts integer not null default 0 check (attempts >= 0),
 claimed_at timestamptz,
 executed_at timestamptz,
 execution_ref text check (length(execution_ref) <= 500),
 last_error text check (length(last_error) <= 500),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index control_proposals_inbox on public.control_proposals(status, created_at);
create index control_proposals_kind_status on public.control_proposals(kind, status, executed_at);

create table public.control_runs (
 id bigint generated always as identity primary key,
 task_id uuid references public.control_tasks(id) on delete set null,
 kind text,
 agent text not null check (length(agent) between 1 and 80),
 model text check (length(model) <= 80),
 outcome text not null check (outcome in ('ok','error')),
 input_tokens integer not null default 0 check (input_tokens between 0 and 10000000),
 output_tokens integer not null default 0 check (output_tokens between 0 and 10000000),
 cost_usd numeric(12,6) not null default 0 check (cost_usd between 0 and 1000),
 duration_ms integer not null default 0 check (duration_ms between 0 and 86400000),
 error text check (length(error) <= 500),
 created_at timestamptz not null default now()
);
create index control_runs_recent on public.control_runs(created_at);

create table public.control_audit (
 id bigint generated always as identity primary key,
 actor_type text not null check (actor_type in ('human','agent','system')),
 actor_id uuid references public.profiles(id) on delete set null,
 actor_name text check (length(actor_name) <= 80),
 action text not null check (length(action) between 1 and 60),
 entity text not null,
 entity_id text not null,
 detail jsonb not null default '{}',
 created_at timestamptz not null default now()
);
create index control_audit_recent on public.control_audit(created_at);

alter table public.control_state enable row level security;
alter table public.control_kinds enable row level security;
alter table public.control_tasks enable row level security;
alter table public.control_proposals enable row level security;
alter table public.control_runs enable row level security;
alter table public.control_audit enable row level security;
revoke all on public.control_state, public.control_kinds, public.control_tasks, public.control_proposals,
 public.control_runs, public.control_audit from public, anon, authenticated;
-- Leitura só para administradores com segundo fator; escrita só através das funções abaixo.
grant select on public.control_state, public.control_kinds, public.control_tasks, public.control_proposals,
 public.control_runs, public.control_audit to authenticated;
grant all on public.control_state, public.control_kinds, public.control_tasks, public.control_proposals,
 public.control_runs, public.control_audit to service_role;
create policy control_admin_read on public.control_state for select to authenticated using (private.is_admin());
create policy control_admin_read on public.control_kinds for select to authenticated using (private.is_admin());
create policy control_admin_read on public.control_tasks for select to authenticated using (private.is_admin());
create policy control_admin_read on public.control_proposals for select to authenticated using (private.is_admin());
create policy control_admin_read on public.control_runs for select to authenticated using (private.is_admin());
create policy control_admin_read on public.control_audit for select to authenticated using (private.is_admin());

create function private.control_audit_add(p_actor_type text, p_actor_id uuid, p_actor_name text, p_action text,
 p_entity text, p_entity_id text, p_detail jsonb default '{}') returns void
language sql security definer set search_path='' as $$
 insert into public.control_audit(actor_type,actor_id,actor_name,action,entity,entity_id,detail)
 values(p_actor_type,p_actor_id,p_actor_name,p_action,p_entity,p_entity_id,coalesce(p_detail,'{}'));
$$;

create function private.control_paused() returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select paused from public.control_state where id), true);
$$;

-- Só cria tarefas para tipos ligados; a chave impede duplicados.
create function private.control_enqueue(p_kind text, p_subject_type text, p_subject_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare tid uuid;
begin
 if not exists(select 1 from public.control_kinds where kind=p_kind and autonomy<>'off') then return null; end if;
 insert into public.control_tasks(kind,subject_type,subject_id,dedupe_key)
 values(p_kind,p_subject_type,p_subject_id,p_kind||':'||p_subject_id)
 on conflict (dedupe_key) do nothing returning id into tid;
 return tid;
end $$;

create function private.control_contact_created() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform private.control_enqueue('contact.reply','contact_request',new.id);
 return new;
end $$;
create trigger contact_requests_control after insert on public.contact_requests
 for each row execute function private.control_contact_created();

revoke all on function private.control_audit_add(text,uuid,text,text,text,text,jsonb), private.control_paused(),
 private.control_enqueue(text,text,uuid), private.control_contact_created() from public, anon, authenticated;

-- ---------------------------------------------------------------------------------
-- Funções de serviço: chamadas pelo servidor da app com a service_role.
-- ---------------------------------------------------------------------------------

-- Animais de canis verificados, publicados nos últimos 14 dias, com fotografia pública.
-- A janela evita inundar a caixa com o histórico quando o tipo é ligado pela primeira vez.
create function public.control_scan_animals() returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if private.control_paused()
  or not exists(select 1 from public.control_kinds where kind='social.new_animal' and autonomy<>'off') then
  return 0;
 end if;
 insert into public.control_tasks(kind,subject_type,subject_id,dedupe_key)
 select 'social.new_animal','animal',a.id,'social.new_animal:'||a.id
 from public.animais a join public.canis c on c.id=a.canil_id
 where c.tipo='canil' and a.status='disponivel' and a.created_at > now() - interval '14 days'
  and private.animal_is_public(a.id)
  and exists(select 1 from public.animal_fotos f where f.animal_id=a.id and f.public_url is not null)
  and not exists(select 1 from public.control_tasks t where t.dedupe_key='social.new_animal:'||a.id)
 order by a.created_at
 limit 50
 on conflict (dedupe_key) do nothing;
 get diagnostics n = row_count;
 return n;
end $$;

create function public.control_claim_tasks(p_handler text, p_worker text, p_kinds text[] default null,
 p_limit integer default 5) returns setof public.control_tasks
language plpgsql security definer set search_path='' as $$
begin
 if p_handler is null or p_handler not in ('server','worker')
  or p_worker is null or p_worker !~ '^[A-Za-z0-9._:-]{1,80}$' then
  raise exception 'Invalid worker' using errcode='22023';
 end if;
 if private.control_paused() then return; end if;
 update public.control_tasks set status='failed', last_error=coalesce(last_error,'Claim expired'), updated_at=now()
 where status='claimed' and claimed_at < now() - interval '15 minutes' and attempts >= 3;
 return query
 update public.control_tasks t set status='claimed', attempts=t.attempts+1, claimed_at=now(), claimed_by=p_worker, updated_at=now()
 where t.id in (
  select q.id from public.control_tasks q join public.control_kinds k on k.kind=q.kind
  where k.autonomy<>'off' and k.handler=p_handler and (p_kinds is null or q.kind=any(p_kinds)) and q.attempts < 3
   and ((q.status='queued' and q.available_at<=now()) or (q.status='claimed' and q.claimed_at < now() - interval '15 minutes'))
  order by q.available_at
  for update of q skip locked
  limit least(greatest(coalesce(p_limit,5),1),20)
 )
 returning t.*;
end $$;

-- Contexto mínimo de que o agente precisa; null quando o assunto já não é válido.
create function public.control_task_context(p_task uuid, p_worker text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare t public.control_tasks; ctx jsonb;
begin
 select * into t from public.control_tasks where id=p_task;
 if not found or t.status<>'claimed' or t.claimed_by is distinct from p_worker then
  raise exception 'Task not claimed' using errcode='42501';
 end if;
 if t.subject_type='animal' then
  select jsonb_build_object(
   'animal', jsonb_build_object('id',a.id,'name',a.nome,'species',a.especie,'breed',a.raca,'sex',a.sexo,
    'age_years',a.idade_anos,'size',a.porte,'description',left(coalesce(a.descricao,''),1500),
    'compatibilities',to_jsonb(a.compatibilidades)),
   'shelter', jsonb_build_object('name',c.nome,'location',c.localizacao),
   'photo_url', (select f.public_url from public.animal_fotos f where f.animal_id=a.id and f.public_url is not null
                 order by f.is_primary desc, f.created_at limit 1),
   'path', '/pt/pets/'||a.id)
  into ctx
  from public.animais a join public.canis c on c.id=a.canil_id
  where a.id=t.subject_id and a.status='disponivel' and private.animal_is_public(a.id);
 elsif t.subject_type='contact_request' then
  -- O email do remetente não é entregue ao agente: só o executor o lê.
  select jsonb_build_object('request', jsonb_build_object('kind',r.kind,'category',r.category,
   'organization',r.organization,'contact_name',r.contact_name,'subject',r.subject,'message',r.message,'status',r.status))
  into ctx
  from public.contact_requests r where r.id=t.subject_id and r.status not in ('closed','declined','resolved');
 end if;
 return ctx;
end $$;

create function public.control_submit_proposal(p_task uuid, p_worker text, p_title text, p_body text,
 p_details jsonb default '{}', p_model text default null, p_author_type text default 'agent') returns uuid
language plpgsql security definer set search_path='' as $$
declare t public.control_tasks; pid uuid;
begin
 select * into t from public.control_tasks where id=p_task for update;
 if not found or t.status<>'claimed' or t.claimed_by is distinct from p_worker then
  raise exception 'Task not claimed' using errcode='42501';
 end if;
 if p_author_type is null or p_author_type not in ('agent','system') then
  raise exception 'Invalid author' using errcode='22023';
 end if;
 insert into public.control_proposals(task_id,kind,subject_type,subject_id,title,body,details,author_type,author,model)
 values(t.id,t.kind,t.subject_type,t.subject_id,trim(p_title),trim(p_body),coalesce(p_details,'{}'),
  p_author_type,p_worker,nullif(trim(p_model),''))
 returning id into pid;
 update public.control_tasks set status='done', last_error=null, updated_at=now() where id=t.id;
 perform private.control_audit_add(p_author_type,null,p_worker,'proposal.created','control_proposals',pid::text,
  jsonb_build_object('kind',t.kind,'model',nullif(trim(p_model),'')));
 return pid;
end $$;

-- Devolve o estado final: 'queued' (nova tentativa), 'failed' ou 'cancelled'.
create function public.control_fail_task(p_task uuid, p_worker text, p_error text, p_retry boolean default true) returns text
language plpgsql security definer set search_path='' as $$
declare t public.control_tasks; next_status text;
begin
 select * into t from public.control_tasks where id=p_task for update;
 if not found or t.status<>'claimed' or t.claimed_by is distinct from p_worker then
  raise exception 'Task not claimed' using errcode='42501';
 end if;
 next_status := case when not coalesce(p_retry,true) then 'cancelled' when t.attempts >= 3 then 'failed' else 'queued' end;
 update public.control_tasks set status=next_status,
  available_at=case when next_status='queued' then now() + interval '5 minutes' * power(2, t.attempts - 1) else available_at end,
  claimed_at=null, claimed_by=null, last_error=left(coalesce(nullif(trim(p_error),''),'Unknown error'),500), updated_at=now()
 where id=t.id;
 return next_status;
end $$;

create function public.control_log_run(p_task uuid, p_agent text, p_model text, p_outcome text,
 p_input_tokens integer default 0, p_output_tokens integer default 0, p_cost_usd numeric default 0,
 p_duration_ms integer default 0, p_error text default null) returns void
language sql security definer set search_path='' as $$
 insert into public.control_runs(task_id,kind,agent,model,outcome,input_tokens,output_tokens,cost_usd,duration_ms,error)
 values(p_task,(select kind from public.control_tasks where id=p_task),p_agent,nullif(trim(p_model),''),p_outcome,
  coalesce(p_input_tokens,0),coalesce(p_output_tokens,0),coalesce(p_cost_usd,0),coalesce(p_duration_ms,0),left(p_error,500));
$$;

-- Aprova o que está pendente nos tipos em modo automático. O ritmo de saída é limitado
-- pelo executor (daily_limit), não aqui.
create function public.control_auto_approve() returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if private.control_paused() then return 0; end if;
 with approved as (
  update public.control_proposals p set status='approved', auto_approved=true, reviewed_at=now(), updated_at=now()
  from public.control_kinds k
  where k.kind=p.kind and k.autonomy='auto' and k.max_autonomy='auto' and p.status='pending'
  returning p.id, p.kind
 ), logged as (
  insert into public.control_audit(actor_type,actor_name,action,entity,entity_id,detail)
  select 'system','autonomia','proposal.approved','control_proposals',id::text,jsonb_build_object('kind',kind,'auto',true)
  from approved returning 1
 )
 select count(*) into n from logged;
 return n;
end $$;

create function public.control_claim_executions(p_limit integer default 10) returns setof public.control_proposals
language plpgsql security definer set search_path='' as $$
declare k record; budget integer;
begin
 if private.control_paused() then return; end if;
 update public.control_proposals set status='failed', last_error=coalesce(last_error,'Execution expired'), updated_at=now()
 where status='executing' and claimed_at < now() - interval '15 minutes' and attempts >= 3;
 for k in select * from public.control_kinds where channel<>'manual' and autonomy<>'off' order by kind loop
  budget := least(greatest(coalesce(p_limit,10),1), 50, k.daily_limit - (
   select count(*) from public.control_proposals x where x.kind=k.kind
    and ((x.status='executed' and x.executed_at > now() - interval '24 hours') or x.status='executing')));
  continue when budget <= 0;
  return query
  update public.control_proposals p set status='executing', attempts=p.attempts+1, claimed_at=now(), updated_at=now()
  where p.id in (
   select x.id from public.control_proposals x
   where x.kind=k.kind and x.attempts < 3
    and (x.status='approved' or (x.status='executing' and x.claimed_at < now() - interval '15 minutes'))
   order by x.reviewed_at, x.id
   for update skip locked
   limit budget
  )
  returning p.*;
 end loop;
end $$;

-- O destinatário só é lido aqui, pelo executor, no momento do envio.
create function public.control_execution_target(p_proposal uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p public.control_proposals; target jsonb;
begin
 select * into p from public.control_proposals where id=p_proposal;
 if not found or p.status<>'executing' then raise exception 'Proposal not executing' using errcode='42501'; end if;
 if p.kind='contact.reply' then
  select jsonb_build_object('recipient',r.email,'name',r.contact_name,'subject',r.subject) into target
  from public.contact_requests r where r.id=p.subject_id;
 end if;
 return target;
end $$;

create function public.control_finish_execution(p_proposal uuid, p_ok boolean, p_ref text default null,
 p_error text default null) returns text
language plpgsql security definer set search_path='' as $$
declare p public.control_proposals; next_status text;
begin
 select * into p from public.control_proposals where id=p_proposal for update;
 if not found or p.status<>'executing' then raise exception 'Proposal not executing' using errcode='42501'; end if;
 if coalesce(p_ok,false) then
  next_status := 'executed';
  update public.control_proposals set status='executed', executed_at=now(), execution_ref=left(nullif(trim(p_ref),''),500),
   last_error=null, updated_at=now() where id=p.id;
  if p.kind='contact.reply' then
   insert into public.contact_request_events(request_id,actor_id,body,internal) values(p.subject_id,p.reviewed_by,left(p.body,4000),false);
   update public.contact_requests set status=case when kind='partnership' and status='new' then 'reviewing'
    when kind='help' and status='new' then 'in_progress' else status end, updated_at=now()
   where id=p.subject_id;
  end if;
  perform private.control_audit_add('system',null,'executor','proposal.executed','control_proposals',p.id::text,
   jsonb_build_object('kind',p.kind,'ref',left(nullif(trim(p_ref),''),500)));
 else
  next_status := case when p.attempts >= 3 then 'failed' else 'approved' end;
  update public.control_proposals set status=next_status, claimed_at=null,
   last_error=left(coalesce(nullif(trim(p_error),''),'Execution failed'),500), updated_at=now()
  where id=p.id;
  if next_status='failed' then
   perform private.control_audit_add('system',null,'executor','proposal.failed','control_proposals',p.id::text,
    jsonb_build_object('kind',p.kind,'error',left(p_error,200)));
  end if;
 end if;
 return next_status;
end $$;

-- ---------------------------------------------------------------------------------
-- Funções de administração: exigem papel admin com segundo fator (private.is_admin).
-- ---------------------------------------------------------------------------------

create function public.control_review(p_proposal uuid, p_decision text, p_title text default null,
 p_body text default null, p_note text default null) returns text
language plpgsql security definer set search_path='' as $$
declare p public.control_proposals; new_title text; new_body text; changed boolean; next_status text;
begin
 if not private.is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_decision is null or p_decision not in ('approve','reject') then raise exception 'Invalid decision' using errcode='22023'; end if;
 select * into p from public.control_proposals where id=p_proposal for update;
 if not found or p.status<>'pending' then raise exception 'Proposal not pending' using errcode='22023'; end if;
 next_status := case p_decision when 'approve' then 'approved' else 'rejected' end;
 new_title := case when p_decision='approve' then coalesce(nullif(trim(p_title),''),p.title) else p.title end;
 new_body := case when p_decision='approve' then coalesce(nullif(trim(p_body),''),p.body) else p.body end;
 changed := new_title<>p.title or new_body<>p.body;
 update public.control_proposals set status=next_status, title=new_title, body=new_body,
  original_title=case when changed then p.title end, original_body=case when changed then p.body end,
  edited=changed, reviewed_by=auth.uid(), reviewed_at=now(), review_note=nullif(trim(p_note),''), updated_at=now()
 where id=p.id;
 perform private.control_audit_add('human',auth.uid(),null,'proposal.'||next_status,'control_proposals',p.id::text,
  jsonb_build_object('kind',p.kind,'edited',changed));
 return next_status;
end $$;

-- Para tipos de canal manual: o administrador publicou fora da plataforma.
create function public.control_mark_executed(p_proposal uuid, p_ref text default null) returns void
language plpgsql security definer set search_path='' as $$
declare p public.control_proposals; ref text := nullif(trim(p_ref),'');
begin
 if not private.is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
 select * into p from public.control_proposals where id=p_proposal for update;
 if not found or p.status<>'approved'
  or not exists(select 1 from public.control_kinds where kind=p.kind and channel='manual') then
  raise exception 'Proposal not publishable' using errcode='22023';
 end if;
 if ref is not null and (ref !~ '^https://[^[:space:]]+$' or length(ref) > 500) then
  raise exception 'Invalid link' using errcode='22023';
 end if;
 update public.control_proposals set status='executed', executed_at=now(), execution_ref=ref, updated_at=now() where id=p.id;
 perform private.control_audit_add('human',auth.uid(),null,'proposal.executed','control_proposals',p.id::text,
  jsonb_build_object('kind',p.kind,'ref',ref));
end $$;

create function public.control_cancel(p_proposal uuid, p_note text default null) returns void
language plpgsql security definer set search_path='' as $$
declare p public.control_proposals;
begin
 if not private.is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
 select * into p from public.control_proposals where id=p_proposal for update;
 if not found or p.status not in ('pending','approved','failed') then
  raise exception 'Proposal not cancellable' using errcode='22023';
 end if;
 update public.control_proposals set status='cancelled', review_note=coalesce(nullif(trim(p_note),''),review_note),
  updated_at=now() where id=p.id;
 perform private.control_audit_add('human',auth.uid(),null,'proposal.cancelled','control_proposals',p.id::text,
  jsonb_build_object('kind',p.kind,'from',p.status));
end $$;

create function public.control_set_paused(p_paused boolean, p_reason text default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
 if p_paused is null then raise exception 'Invalid state' using errcode='22023'; end if;
 update public.control_state set paused=p_paused, paused_reason=case when p_paused then left(nullif(trim(p_reason),''),300) end,
  updated_by=auth.uid(), updated_at=now() where id;
 perform private.control_audit_add('human',auth.uid(),null,case when p_paused then 'control.paused' else 'control.resumed' end,
  'control_state','global',jsonb_build_object('reason',left(nullif(trim(p_reason),''),300)));
end $$;

create function public.control_set_kind(p_kind text, p_autonomy text, p_handler text, p_daily_limit integer) returns void
language plpgsql security definer set search_path='' as $$
declare k public.control_kinds;
begin
 if not private.is_admin() then raise exception 'Forbidden' using errcode='42501'; end if;
 select * into k from public.control_kinds where kind=p_kind for update;
 if not found then raise exception 'Unknown kind' using errcode='22023'; end if;
 -- As restrições da tabela recusam autonomia acima do máximo e handlers não suportados.
 update public.control_kinds set autonomy=p_autonomy, handler=p_handler, daily_limit=p_daily_limit,
  updated_by=auth.uid(), updated_at=now() where kind=p_kind;
 perform private.control_audit_add('human',auth.uid(),null,'kind.updated','control_kinds',p_kind,
  jsonb_build_object('before',jsonb_build_object('autonomy',k.autonomy,'handler',k.handler,'daily_limit',k.daily_limit),
   'after',jsonb_build_object('autonomy',p_autonomy,'handler',p_handler,'daily_limit',p_daily_limit)));
end $$;

revoke all on function public.control_scan_animals(), public.control_claim_tasks(text,text,text[],integer),
 public.control_task_context(uuid,text), public.control_submit_proposal(uuid,text,text,text,jsonb,text,text),
 public.control_fail_task(uuid,text,text,boolean),
 public.control_log_run(uuid,text,text,text,integer,integer,numeric,integer,text),
 public.control_auto_approve(), public.control_claim_executions(integer), public.control_execution_target(uuid),
 public.control_finish_execution(uuid,boolean,text,text),
 public.control_review(uuid,text,text,text,text), public.control_mark_executed(uuid,text),
 public.control_cancel(uuid,text), public.control_set_paused(boolean,text),
 public.control_set_kind(text,text,text,integer)
 from public, anon, authenticated;
grant execute on function public.control_scan_animals(), public.control_claim_tasks(text,text,text[],integer),
 public.control_task_context(uuid,text), public.control_submit_proposal(uuid,text,text,text,jsonb,text,text),
 public.control_fail_task(uuid,text,text,boolean),
 public.control_log_run(uuid,text,text,text,integer,integer,numeric,integer,text),
 public.control_auto_approve(), public.control_claim_executions(integer), public.control_execution_target(uuid),
 public.control_finish_execution(uuid,boolean,text,text)
 to service_role;
grant execute on function public.control_review(uuid,text,text,text,text), public.control_mark_executed(uuid,text),
 public.control_cancel(uuid,text), public.control_set_paused(boolean,text),
 public.control_set_kind(text,text,text,integer)
 to authenticated;

commit;
