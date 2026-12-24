import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import worker from "../dist/server/index.js";

const root = resolve(import.meta.dirname, "..");
const port = Number(process.env.PORT || 4428);
const dbPath = resolve(root, process.env.LINGWUTAI_LOCAL_DB || "tmp/local-preview.sqlite");
mkdirSync(dirname(dbPath), { recursive: true });
const sqlite = new DatabaseSync(dbPath);
sqlite.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000");
sqlite.exec("CREATE TABLE IF NOT EXISTS local_schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)");

const applied = sqlite.prepare("SELECT name FROM local_schema_migrations WHERE name=?");
const record = sqlite.prepare("INSERT INTO local_schema_migrations(name) VALUES (?)");
const migrations = resolve(root, "drizzle");
for (const name of readdirSync(migrations).filter((file) => /^\d{4}_.+\.sql$/.test(file)).sort()) {
  sqlite.exec("BEGIN IMMEDIATE");
  try {
    if (!applied.get(name)) {
      for (const statement of readFileSync(resolve(migrations, name), "utf8").split("--> statement-breakpoint")) {
        if (statement.trim()) sqlite.exec(statement);
      }
      record.run(name);
    }
    sqlite.exec("COMMIT");
  } catch (error) {
    sqlite.exec("ROLLBACK");
    throw new Error(`Migration ${name} failed: ${error.message}`);
  }
}

sqlite.exec("UPDATE warehouses SET name='行政办公室',address='厦门分部办公区（演示）' WHERE id=1");
sqlite.exec("UPDATE warehouses SET active=0 WHERE id=2 AND name='二号仓'");
sqlite.exec("INSERT OR IGNORE INTO warehouses(id,name,address,active) VALUES (3,'行政仓库','厦门分部办公区（演示）',1)");
sqlite.exec("UPDATE warehouses SET name='行政仓库',address='厦门分部办公区（演示）',active=1 WHERE id=3");

const DB = {
  prepare(sql) {
    const statement = sqlite.prepare(sql);
    const bind = (...values) => ({
      first: () => statement.get(...values) ?? null,
      all: () => ({ results: statement.all(...values) }),
      run: () => {
        const result = statement.run(...values);
        return { meta: { changes: result.changes, last_row_id: result.lastInsertRowid } };
      },
    });
    return { bind, ...bind() };
  },
  batch(statements) {
    sqlite.exec("BEGIN IMMEDIATE");
    try {
      const results = statements.map((statement) => statement.run());
      sqlite.exec("COMMIT");
      return results;
    } catch (error) {
      sqlite.exec("ROLLBACK");
      throw error;
    }
  },
};

const env = {
  DB,
  LOCAL_PREVIEW_DB: true,
  PUBLIC_BASE_URL: `http://127.0.0.1:${port}`,
};

const server = createServer(async (incoming, outgoing) => {
  try {
    const chunks = [];
    for await (const chunk of incoming) chunks.push(chunk);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const request = new Request(`http://127.0.0.1:${port}${incoming.url}`, {
      method: incoming.method,
      headers: incoming.headers,
      body: ["GET", "HEAD"].includes(incoming.method) ? undefined : body,
      duplex: "half",
    });
    const response = await worker.fetch(request, env, {});
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    outgoing.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    outgoing.end(error?.stack || String(error));
  }
});

server.listen(port, "127.0.0.1", () => console.log(`Local preview: http://127.0.0.1:${port}/?view=inventory`));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.close(() => process.exit(0)));

