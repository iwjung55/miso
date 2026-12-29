// Local operator utility only. Never route these actions through the HTTP handler.
import { DatabaseSync } from 'node:sqlite';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function review(file, action, id, now = Date.now()) {
  if (!file || !existsSync(file)) throw Error('Set CIRCLE_DB to the existing Circle database path.');
  if (action !== 'list' && (!['dismiss', 'remove-profile'].includes(action) || !/^[\w-]{32}$/.test(id)))
    throw Error('Use list, dismiss <report-id> or remove-profile <report-id>.');
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON; BEGIN IMMEDIATE');
    db.prepare('DELETE FROM reports WHERE created<=?').run(now - 30 * 86400000);
    let result;
    if (action === 'list') {
      result = db
        .prepare(
          `SELECT id, reason, nickname, created, count(*) OVER (PARTITION BY target) AS openReports
        FROM reports ORDER BY created`,
        )
        .all();
    } else {
      const sql =
        action === 'dismiss'
          ? 'DELETE FROM reports WHERE id=?'
          : 'DELETE FROM cats WHERE id=(SELECT target FROM reports WHERE id=?)';
      if (!db.prepare(sql).run(id).changes) throw Error('No open report with that ID.');
      result = { action, resolved: true };
    }
    db.exec('COMMIT');
    return result;
  } finally {
    db.close();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const result = review(process.env.CIRCLE_DB, process.argv[2], process.argv[3]);
  console.log(JSON.stringify(result, null, 2));
}
