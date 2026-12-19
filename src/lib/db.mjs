export const sql = (e, q, ...args) => e.DB.prepare(q).bind(...args);
