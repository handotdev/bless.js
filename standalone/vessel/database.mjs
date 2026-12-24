// Optional diagnostic build for db-probe.mjs. Observe the WAL transition,
// opening a database and executing a prepared statement. Collect no
// SQL, arguments, filesystem paths, session IDs or application values.
import assert from 'node:assert/strict'
import {replace} from './shared.mjs'

export function database(bridge,kind){
  assert.equal(kind,'waits','Diagnostic mode must be observe or waits')
  let c=bridge['database.c']
  c=replace(c,'    sqlite3 *db=NULL;',`    const double open_at=monotonic_ms();
    sqlite3 *db=NULL;`)
  c=replace(c,'    const int timeout=e->db_timeout[index];',`    const double setup_at=monotonic_ms();
    const int timeout=e->db_timeout[index];`)
  c=replace(c,'    if (changed) sqlite3_busy_timeout(db,timeout);',String.raw`    const double waited=monotonic_ms()-setup_at;
    if (rc!=SQLITE_OK || waited>75)
        fprintf(stderr,"sql-probe op=wal status=%d elapsed=%.3f\n",rc,waited);
    if (changed) sqlite3_busy_timeout(db,timeout);`)
  c=replace(c,'    if (rc==SQLITE_OK) rc=sqlite3_busy_timeout(db,timeout);',String.raw`    const double opened=monotonic_ms()-open_at;
    if (rc!=SQLITE_OK || opened>75)
        fprintf(stderr,"sql-probe op=open status=%d elapsed=%.3f\n",rc,opened);
    if (rc==SQLITE_OK) rc=sqlite3_busy_timeout(db,timeout);`)
  const before='    JSValue output=rc==SQLITE_OK ? results(ctx,stmt,db,mode) : sql_error(ctx,rc);\n    int finish=release_statement(e,stmt,slot,reusable && !JS_IsException(output));'
  c=replace(c,before,String.raw`    const double run_at=monotonic_ms();
    const int prior=sqlite3_get_autocommit(db);
    const int writing=mode && !strcmp(mode,"run");
    JSValue output=rc==SQLITE_OK ? results(ctx,stmt,db,mode) : sql_error(ctx,rc);
    const double executed=monotonic_ms()-run_at;
    const int finish=release_statement(e,stmt,slot,reusable && !JS_IsException(output));
    const double elapsed=monotonic_ms()-run_at;
    if (rc!=SQLITE_OK || finish!=SQLITE_OK || elapsed>75)
        fprintf(stderr,"sql-probe op=statement status=%d finish=%d writing=%d before=%d after=%d execution=%.3f elapsed=%.3f\n",
            rc,finish,writing,prior,sqlite3_get_autocommit(db),executed,elapsed);`)
  bridge['database.c']=c
}
