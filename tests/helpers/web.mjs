import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";

// Пустая база SQLite в памяти со схемой проекта.
export function memoryDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(new URL("../../db/schema.sql", import.meta.url), "utf8"),
  );
  return db;
}

// Обёртка SQLite с интерфейсом D1 (prepare/bind/run/first/all/batch).
export function d1(db) {
  return {
    prepare(q) {
      const stmt = db.prepare(q);
      function bind(...args) {
        return {
          bind,
          run: () => stmt.run(...args),
          first: () => stmt.get(...args),
          all: () => ({ results: stmt.all(...args) }),
        };
      }
      return bind();
    },
    batch: (xs) => xs.map((x) => x.all()),
  };
}
