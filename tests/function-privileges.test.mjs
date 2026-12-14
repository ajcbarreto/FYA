import test from "node:test";
import assert from "node:assert/strict";
import { createTestDatabase } from "../scripts/test-database.mjs";

// SECURITY DEFINER functions in public that anyone holding the public key may call, written as
// name(type, type). They run with the owner's rights and bypass RLS, so each entry is a decision.
const ANON_DEFINER_FUNCTIONS = [];

test("the test database starts from the Supabase default grants", async () => {
  const db = await createTestDatabase();
  try {
    await db.exec(
      "create function public.grant_canary() returns integer language sql as 'select 1'; revoke all on function public.grant_canary() from public; create table public.grant_canary_rows(id integer)",
    );
    // Without the defaults these are all false, and the privilege tests below would pass for nothing.
    assert.deepEqual(
      (
        await db.query(`select
          has_function_privilege('anon','public.grant_canary()','execute') anon_function,
          has_function_privilege('authenticated','public.grant_canary()','execute') authenticated_function,
          has_table_privilege('anon','public.grant_canary_rows','select') anon_table,
          has_table_privilege('authenticated','public.grant_canary_rows','insert') authenticated_table`)
      ).rows[0],
      {
        anon_function: true,
        authenticated_function: true,
        anon_table: true,
        authenticated_table: true,
      },
    );
  } finally {
    await db.close();
  }
});

test("only the service role can claim email jobs", async () => {
  const db = await createTestDatabase();
  try {
    await db.exec(
      "insert into email_outbox(recipient,animal_name) values('adopter@test.local','Luna')",
    );
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role}`);
      try {
        await assert.rejects(
          db.query("select * from claim_email_jobs()"),
          /permission denied for function claim_email_jobs/,
          `${role} must not claim email jobs`,
        );
      } finally {
        await db.exec("reset role");
      }
    }
    assert.equal(
      (await db.query("select attempts from email_outbox")).rows[0].attempts,
      0,
      "a refused call must not consume a delivery attempt",
    );
    await db.exec("set role service_role");
    assert.deepEqual(
      (await db.query("select recipient,attempts from claim_email_jobs()"))
        .rows,
      [{ recipient: "adopter@test.local", attempts: 1 }],
    );
  } finally {
    await db.close();
  }
});

test("anon can execute only the listed SECURITY DEFINER functions", async () => {
  const db = await createTestDatabase();
  try {
    const executable = (
      await db.query(`select format('%s(%s)',p.proname,oidvectortypes(p.proargtypes)) signature
        from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and p.prosecdef and has_function_privilege('anon',p.oid,'execute')
        order by 1`)
    ).rows.map((row) => row.signature);
    const unlisted = executable.filter(
      (name) => !ANON_DEFINER_FUNCTIONS.includes(name),
    );
    const stale = ANON_DEFINER_FUNCTIONS.filter(
      (name) => !executable.includes(name),
    );
    assert.deepEqual(
      unlisted,
      [],
      `anon can execute SECURITY DEFINER functions that are not listed as public: ${unlisted.join(", ")}. Revoke execute from anon (revoking from public is not enough) or list them.`,
    );
    assert.deepEqual(
      stale,
      [],
      `listed as public but not executable by anon: ${stale.join(", ")}`,
    );
  } finally {
    await db.close();
  }
});
