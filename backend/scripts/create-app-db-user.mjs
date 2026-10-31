// Cria o usuário de banco da aplicação (sem superusuário), transfere a posse dos objetos do
// ConnexaChat para ele e atualiza o backend/.env. Não imprime senhas.
// Uso: cd backend && npm run db:app-user   (o .env precisa estar com o usuário administrador do banco)
import fs from "fs";
import crypto from "crypto";
import pg from "pg";

const APP_ROLE = "connexachat_app";
const raw = fs.readFileSync(".env", "utf8");
const env = Object.fromEntries(raw.split(/\r?\n/).filter(l => l.includes("=") && !l.trim().startsWith("#")).map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));
if (env.DB_USER === APP_ROLE) {
  console.log("O .env já usa", APP_ROLE, "- nada a fazer.");
  process.exit(0);
}
const conn = { host: env.DB_HOST, port: Number(env.DB_PORT), database: env.DB_NAME };
const admin = new pg.Client({ ...conn, user: env.DB_USER, password: env.DB_PASS });
await admin.connect();
const appPass = crypto.randomBytes(24).toString("base64url");

try {
  await admin.query("BEGIN");
  const exists = (await admin.query("SELECT 1 FROM pg_roles WHERE rolname = $1", [APP_ROLE])).rowCount > 0;
  // Senha passada como literal escapado pelo próprio driver (não aparece em logs desta execução)
  const pw = admin.escapeLiteral(appPass);
  await admin.query(exists
    ? `ALTER ROLE ${APP_ROLE} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${pw}`
    : `CREATE ROLE ${APP_ROLE} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 50 PASSWORD ${pw}`);

  const db = admin.escapeIdentifier(env.DB_NAME);
  await admin.query(`ALTER DATABASE ${db} OWNER TO ${APP_ROLE}`);
  await admin.query(`ALTER SCHEMA public OWNER TO ${APP_ROLE}`);
  // Tabelas, sequências, views e tipos (enums) do schema public passam para o usuário da aplicação
  const { rows: rels } = await admin.query(`
    SELECT c.relname, c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','S','f')`);
  let moved = 0;
  for (const r of rels) {
    if (r.relkind === "S") {
      // Sequências ligadas a uma coluna acompanham a tabela; as soltas são transferidas aqui
      const owned = (await admin.query(`SELECT 1 FROM pg_depend d JOIN pg_class s ON s.oid = d.objid WHERE s.relname = $1 AND d.deptype = 'a'`, [r.relname])).rowCount > 0;
      if (owned) continue;
    }
    const kind = { r: "TABLE", p: "TABLE", v: "VIEW", m: "MATERIALIZED VIEW", S: "SEQUENCE", f: "FOREIGN TABLE" }[r.relkind];
    await admin.query(`ALTER ${kind} public.${admin.escapeIdentifier(r.relname)} OWNER TO ${APP_ROLE}`);
    moved += 1;
  }
  const { rows: types } = await admin.query(`
    SELECT t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typtype IN ('e','d','c') AND NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.reltype = t.oid)`);
  for (const t of types) await admin.query(`ALTER TYPE public.${admin.escapeIdentifier(t.typname)} OWNER TO ${APP_ROLE}`);

  // Só o usuário da aplicação (e o administrador) conecta neste banco
  await admin.query(`REVOKE ALL ON DATABASE ${db} FROM PUBLIC`);
  await admin.query(`GRANT CONNECT, TEMPORARY ON DATABASE ${db} TO ${APP_ROLE}`);
  await admin.query("COMMIT");
  console.log(`Usuário ${APP_ROLE} pronto; objetos transferidos: ${moved} relações, ${types.length} tipos.`);
} catch (err) {
  await admin.query("ROLLBACK").catch(() => undefined);
  console.error("ERRO (nada foi alterado):", err.message);
  process.exit(1);
} finally {
  await admin.end();
}

// Confere a conexão com o novo usuário antes de mexer no .env
const app = new pg.Client({ ...conn, user: APP_ROLE, password: appPass });
await app.connect();
const { rows: [chk] } = await app.query(`SELECT current_user, (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS superuser, (SELECT count(*) FROM "Users")::int AS users`);
await app.query(`CREATE TABLE "__perm_check" (id int); DROP TABLE "__perm_check";`);
await app.end();
console.log("Conexão como", chk.current_user, "| superusuário:", chk.superuser, "| lê Users:", chk.users >= 0, "| cria/remove tabela: ok");

// Backup do .env com o administrador (ignorado pelo git: .env.*) e troca para o novo usuário
fs.writeFileSync(".env.backup-postgres-admin", raw, { mode: 0o600 });
const nl = raw.includes("\r\n") ? "\r\n" : "\n";
const updated = raw
  .replace(/^DB_USER=.*$/m, `DB_USER=${APP_ROLE}`)
  .replace(/^DB_PASS=.*$/m, `DB_PASS=${appPass}`)
  .replace(/^DB_USER=/m, `# Usuário próprio da aplicação (sem superusuário). Admin do banco: veja .env.backup-postgres-admin${nl}DB_USER=`);
fs.writeFileSync(".env", updated);
console.log(".env atualizado (backup do anterior em .env.backup-postgres-admin)");
