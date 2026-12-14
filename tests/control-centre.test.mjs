import { test } from "node:test";
import assert from "node:assert/strict";
import { createTestDatabase } from "../scripts/test-database.mjs";

const ADMIN = "70000000-0000-0000-0000-000000000001";
const SHELTER_OWNER = "70000000-0000-0000-0000-000000000002";
const USER = "70000000-0000-0000-0000-000000000003";

async function setup() {
  const db = await createTestDatabase({ supabaseDefaults: true });
  for (const [id, role] of [
    [ADMIN, "user"],
    [SHELTER_OWNER, "canil"],
    [USER, "user"],
  ])
    await db.query(
      "insert into auth.users(id,email,raw_user_meta_data) values($1,$2,$3)",
      [id, `${id}@test.local`, JSON.stringify({ role })],
    );
  await db.query("update profiles set role='admin' where id=$1", [ADMIN]);
  const shelter = (
    await db.query("select id from canis where owner_profile_id=$1", [
      SHELTER_OWNER,
    ])
  ).rows[0].id;
  await db.query(
    "update canis set verificado=true, nome='Canil Teste', localizacao='Braga' where id=$1",
    [shelter],
  );
  /** Runs SQL as a role; `aal` defaults to aal2 (second factor completed). */
  async function as(role, sub, sql, args = [], aal = "aal2") {
    await db.exec(`set role ${role}`);
    await db.query(
      "select set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claim.aal',$2,false)",
      [sub ?? "", aal],
    );
    try {
      return await db.query(sql, args);
    } finally {
      await db.exec("reset role");
      await db.exec(
        "select set_config('request.jwt.claim.sub','',false), set_config('request.jwt.claim.aal','',false)",
      );
    }
  }
  const service = (sql, args) => as("service_role", null, sql, args);
  const admin = (sql, args, aal) => as("authenticated", ADMIN, sql, args, aal);
  async function addAnimal(name, { photo = true } = {}) {
    const id = (
      await db.query(
        "insert into animais(canil_id,nome,especie,sexo,idade_anos,porte,descricao,status) values($1,$2,'cao','macho',3,'medio','Brincalhão e meigo.','disponivel') returning id",
        [shelter, name],
      )
    ).rows[0].id;
    if (photo)
      await db.query(
        "insert into animal_fotos(animal_id,storage_path,public_url,is_primary) values($1,$2,$3,true)",
        [id, `${id}/1.jpg`, `https://example.supabase.co/${id}.jpg`],
      );
    return id;
  }
  return { db, shelter, as, service, admin, addAnimal };
}

test("control centre functions keep anon and ordinary users out, even with Supabase default grants", async () => {
  const { db, as, admin } = await setup();
  try {
    const exposed = (
      await db.query(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and p.proname like 'control\\_%'
          and has_function_privilege('anon', p.oid, 'execute')`)
    ).rows;
    assert.deepEqual(exposed, [], "no control function is executable by anon");
    for (const fn of [
      "control_claim_tasks('worker','pc')",
      "control_scan_animals()",
      "control_claim_executions()",
      "control_auto_approve()",
    ])
      await assert.rejects(
        as("authenticated", ADMIN, `select * from ${fn}`),
        /permission denied/,
        `${fn} is reserved for the server`,
      );
    for (const table of [
      "control_state",
      "control_kinds",
      "control_tasks",
      "control_proposals",
      "control_runs",
      "control_audit",
    ]) {
      await assert.rejects(
        as("anon", null, `select * from ${table}`),
        /permission denied/,
      );
      assert.equal(
        (await as("authenticated", USER, `select * from ${table}`)).rows.length,
        0,
        `${table} is invisible to ordinary users`,
      );
    }
    assert.equal(
      (await admin("select * from control_kinds")).rows.length,
      2,
      "an administrator with a second factor reads the settings",
    );
    assert.equal(
      (await admin("select * from control_kinds", [], "aal1")).rows.length,
      0,
      "a password-only administrator session reads nothing",
    );
    await assert.rejects(
      as("authenticated", USER, "select control_set_paused(true,'x')"),
      /Forbidden/,
    );
    await assert.rejects(
      admin("select control_set_paused(true,'x')", [], "aal1"),
      /Forbidden/,
    );
  } finally {
    await db.close();
  }
});

test("a new animal becomes one proposal that an administrator edits, approves and marks as published", async () => {
  const { db, service, admin, addAnimal } = await setup();
  try {
    const animal = await addAnimal("Bolinha");
    await addAnimal("Sem Foto", { photo: false });
    assert.equal(
      (await service("select control_scan_animals() n")).rows[0].n,
      1,
      "only public animals with a photo are queued",
    );
    assert.equal(
      (await service("select control_scan_animals() n")).rows[0].n,
      0,
      "scanning again does not duplicate",
    );
    assert.equal(
      (await service("select * from control_claim_tasks('worker','agente:pc')"))
        .rows.length,
      0,
      "server-handled kinds are not given to the PC worker",
    );
    const [task] = (
      await service("select * from control_claim_tasks('server','servidor')")
    ).rows;
    assert.equal(task.kind, "social.new_animal");
    await assert.rejects(
      service("select control_task_context($1,'outro')", [task.id]),
      /Task not claimed/,
      "only the claiming worker reads the context",
    );
    const context = (
      await service("select control_task_context($1,'servidor') c", [task.id])
    ).rows[0].c;
    assert.equal(context.animal.name, "Bolinha");
    assert.equal(context.shelter.location, "Braga");
    assert.equal(context.path, `/pt/pets/${animal}`);
    assert.match(context.photo_url, /^https:\/\//);
    const proposal = (
      await service(
        "select control_submit_proposal($1,'servidor','Novo para adoção: Bolinha','Texto inicial',$2,null,'system') id",
        [task.id, JSON.stringify({ link: `https://fya.pt/pt/pets/${animal}` })],
      )
    ).rows[0].id;
    await assert.rejects(
      service(
        "select control_submit_proposal($1,'servidor','Outra','Outra',null,null,'system')",
        [task.id],
      ),
      /Task not claimed/,
      "a finished task cannot receive a second proposal",
    );
    assert.equal(
      (
        await admin(
          "select control_review($1,'approve',null,'Texto revisto','ok') s",
          [proposal],
        )
      ).rows[0].s,
      "approved",
    );
    const reviewed = (
      await db.query("select * from control_proposals where id=$1", [proposal])
    ).rows[0];
    assert.equal(reviewed.body, "Texto revisto");
    assert.equal(reviewed.original_body, "Texto inicial");
    assert.equal(reviewed.edited, true);
    assert.equal(reviewed.reviewed_by, ADMIN);
    assert.equal(
      (await service("select * from control_claim_executions()")).rows.length,
      0,
      "manual-channel proposals are never executed by the server",
    );
    await assert.rejects(
      admin("select control_mark_executed($1,'javascript:alert(1)')", [
        proposal,
      ]),
      /Invalid link/,
    );
    await admin(
      "select control_mark_executed($1,'https://instagram.com/p/abc')",
      [proposal],
    );
    assert.equal(
      (
        await db.query("select status from control_proposals where id=$1", [
          proposal,
        ])
      ).rows[0].status,
      "executed",
    );
    const audit = (
      await db.query("select actor_type, action from control_audit order by id")
    ).rows.map((r) => `${r.actor_type}:${r.action}`);
    assert.deepEqual(audit, [
      "system:proposal.created",
      "human:proposal.approved",
      "human:proposal.executed",
    ]);
  } finally {
    await db.close();
  }
});

test("the kill switch stops claims and executions, and autonomy cannot exceed its maximum", async () => {
  const { db, service, admin, addAnimal } = await setup();
  try {
    await addAnimal("Pausado");
    await admin("select control_set_paused(true,'teste')");
    assert.equal(
      (await service("select control_scan_animals() n")).rows[0].n,
      0,
    );
    assert.equal(
      (await service("select * from control_claim_tasks('server','servidor')"))
        .rows.length,
      0,
    );
    await admin("select control_set_paused(false,null)");
    assert.equal(
      (await service("select control_scan_animals() n")).rows[0].n,
      1,
    );
    await assert.rejects(
      admin("select control_set_kind('social.new_animal','auto','server',20)"),
      /check constraint/,
      "a manual channel can never run in automatic mode",
    );
    await assert.rejects(
      admin("select control_set_kind('contact.reply','approve','server',20)"),
      /check constraint/,
      "a kind only runs on the handlers that support it",
    );
    await admin(
      "select control_set_kind('social.new_animal','off','server',20)",
    );
    assert.equal(
      (await service("select * from control_claim_tasks('server','servidor')"))
        .rows.length,
      0,
      "switched-off kinds keep their queue but hand out nothing",
    );
    const change = (
      await db.query(
        "select detail from control_audit where action='kind.updated'",
      )
    ).rows[0].detail;
    assert.equal(change.before.autonomy, "approve");
    assert.equal(change.after.autonomy, "off");
  } finally {
    await db.close();
  }
});

test("a contact reply is drafted without the sender's email, approved, sent once and recorded on the request", async () => {
  const { db, service, admin } = await setup();
  try {
    await admin(
      "select control_set_kind('contact.reply','approve','worker',2)",
    );
    const request = (
      await service(
        "select submit_partnership('Associação Patas','Ana Silva','ana@example.org','','goods','Ração','Podemos doar ração todos os meses.',true) id",
      )
    ).rows[0].id;
    const [task] = (
      await service(
        "select * from control_claim_tasks('worker','agente:pc',array['contact.reply'])",
      )
    ).rows;
    assert.equal(task.subject_id, request);
    const context = (
      await service("select control_task_context($1,'agente:pc') c", [task.id])
    ).rows[0].c;
    assert.equal(context.request.organization, "Associação Patas");
    assert.ok(
      !JSON.stringify(context).includes("ana@example.org"),
      "the agent never sees the email address",
    );
    await service(
      "select control_log_run($1,'agente:pc','qwen3.5:9b','ok',900,250,0,42000,null)",
      [task.id],
    );
    const proposal = (
      await service(
        "select control_submit_proposal($1,'agente:pc','Re: Ração','Olá Ana, obrigado pelo contacto.','{}','qwen3.5:9b') id",
        [task.id],
      )
    ).rows[0].id;
    assert.equal(
      (await service("select * from control_claim_executions()")).rows.length,
      0,
      "nothing is sent before approval",
    );
    await admin("select control_review($1,'approve')", [proposal]);
    const [execution] = (
      await service("select * from control_claim_executions()")
    ).rows;
    assert.equal(execution.id, proposal);
    assert.equal(
      (await service("select control_execution_target($1) t", [proposal]))
        .rows[0].t.recipient,
      "ana@example.org",
    );
    assert.equal(
      (
        await service(
          "select control_finish_execution($1,false,null,'Email provider 500') s",
          [proposal],
        )
      ).rows[0].s,
      "approved",
      "a failed send is retried",
    );
    await service("select * from control_claim_executions()");
    assert.equal(
      (
        await service("select control_finish_execution($1,true,'re_123') s", [
          proposal,
        ])
      ).rows[0].s,
      "executed",
    );
    const events = (
      await db.query(
        "select body, internal, actor_id from contact_request_events where request_id=$1",
        [request],
      )
    ).rows;
    assert.deepEqual(events, [
      {
        body: "Olá Ana, obrigado pelo contacto.",
        internal: false,
        actor_id: ADMIN,
      },
    ]);
    assert.equal(
      (
        await db.query("select status from contact_requests where id=$1", [
          request,
        ])
      ).rows[0].status,
      "reviewing",
    );
    const run = (await db.query("select kind, input_tokens from control_runs"))
      .rows[0];
    assert.deepEqual(run, { kind: "contact.reply", input_tokens: 900 });
  } finally {
    await db.close();
  }
});

test("automatic mode approves pending proposals and the executor respects the daily limit", async () => {
  const { db, service } = await setup();
  try {
    // No kind ships with automatic mode yet; a test-only kind exercises the mechanism.
    await db.exec(`insert into control_kinds(kind,channel,handlers,handler,max_autonomy,autonomy,daily_limit)
      values('test.auto','email',array['worker'],'worker','auto','auto',2)`);
    for (let i = 0; i < 3; i++) {
      const subject = `80000000-0000-0000-0000-00000000000${i}`;
      const task = (
        await db.query(
          "insert into control_tasks(kind,subject_type,subject_id,dedupe_key) values('test.auto','contact_request',$1,$2) returning id",
          [subject, `test.auto:${subject}`],
        )
      ).rows[0].id;
      await service(
        "select * from control_claim_tasks('worker','agente:pc',array['test.auto'])",
      );
      await service(
        "select control_submit_proposal($1,'agente:pc','Assunto','Corpo','{}','modelo')",
        [task],
      );
    }
    assert.equal(
      (await service("select control_auto_approve() n")).rows[0].n,
      3,
    );
    assert.equal(
      (await service("select * from control_claim_executions(10)")).rows.length,
      2,
      "only two executions per 24 hours",
    );
    assert.equal(
      (
        await db.query(
          "select count(*)::int n from control_audit where actor_type='system' and action='proposal.approved'",
        )
      ).rows[0].n,
      3,
    );
  } finally {
    await db.close();
  }
});

test("failed tasks back off, then give up after three attempts", async () => {
  const { db, service, addAnimal } = await setup();
  try {
    await addAnimal("Teimoso");
    await service("select control_scan_animals()");
    let [task] = (
      await service("select * from control_claim_tasks('server','servidor')")
    ).rows;
    assert.equal(
      (
        await service("select control_fail_task($1,'servidor','timeout') s", [
          task.id,
        ])
      ).rows[0].s,
      "queued",
    );
    assert.equal(
      (await service("select * from control_claim_tasks('server','servidor')"))
        .rows.length,
      0,
      "the retry waits for its backoff",
    );
    for (const expected of ["queued", "failed"]) {
      await db.query(
        "update control_tasks set available_at=now() where id=$1",
        [task.id],
      );
      [task] = (
        await service("select * from control_claim_tasks('server','servidor')")
      ).rows;
      assert.equal(
        (
          await service("select control_fail_task($1,'servidor','timeout') s", [
            task.id,
          ])
        ).rows[0].s,
        expected,
      );
    }
    const animal = await addAnimal("Retirado");
    await service("select control_scan_animals()");
    [task] = (
      await service("select * from control_claim_tasks('server','servidor')")
    ).rows;
    assert.equal(task.subject_id, animal);
    await db.query("update animais set status='adotado' where id=$1", [animal]);
    assert.equal(
      (await service("select control_task_context($1,'servidor') c", [task.id]))
        .rows[0].c,
      null,
      "an animal that is no longer available yields no context",
    );
    assert.equal(
      (
        await service(
          "select control_fail_task($1,'servidor','Subject unavailable',false) s",
          [task.id],
        )
      ).rows[0].s,
      "cancelled",
    );
  } finally {
    await db.close();
  }
});
