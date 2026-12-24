// Optional diagnostic build for db-probe.mjs. Observe the existing setup
// lock, opening a database and executing a prepared statement. Collect no
// SQL, arguments, filesystem paths, session IDs or application values.
import assert from 'node:assert/strict'
import {replace} from './shared.mjs'

export function database(bridge,kind){
  assert.equal(kind,'waits','Diagnostic mode must be observe or waits')
  let c=bridge['database.c']
  c=replace(c,'    if (!begin_db_setup(e)) return sql_error(ctx,SQLITE_BUSY);',String.raw`    const double setup_at=monotonic_ms();
    const bool has_setup=begin_db_setup(e);
    const double waited=monotonic_ms()-setup_at;
    if (!has_setup || waited>75)
        fprintf(stderr,"sql-probe op=setup status=%d elapsed=%.3f\n",has_setup ? SQLITE_OK : SQLITE_BUSY,waited);
    if (!has_setup) return sql_error(ctx,SQLITE_BUSY);
    const double open_at=monotonic_ms();`)
  c=replace(c,'    if (rc==SQLITE_OK) rc=sqlite3_busy_timeout(db,timeout);',String.raw`    const double opened=monotonic_ms()-open_at;
    if (rc!=SQLITE_OK || opened>75)
        fprintf(stderr,"sql-probe op=open status=%d elapsed=%.3f\n",rc,opened);
    if (rc==SQLITE_OK) rc=sqlite3_busy_timeout(db,timeout);`)
  const before='    JSValue output=rc==SQLITE_OK ? results(ctx,stmt,db,mode) : sql_error(ctx,rc);\n    sqlite3_finalize(stmt);'
  c=replace(c,before,String.raw`    const double run_at=monotonic_ms();
    const int prior=sqlite3_get_autocommit(db);
    const int writing=mode && !strcmp(mode,"run");
    JSValue output=rc==SQLITE_OK ? results(ctx,stmt,db,mode) : sql_error(ctx,rc);
    const double executed=monotonic_ms()-run_at;
    const int finish=sqlite3_finalize(stmt);
    const double elapsed=monotonic_ms()-run_at;
    if (rc!=SQLITE_OK || finish!=SQLITE_OK || elapsed>75)
        fprintf(stderr,"sql-probe op=statement status=%d finish=%d writing=%d setup=%d before=%d after=%d execution=%.3f elapsed=%.3f\n",
            rc,finish,writing,e->opening_db,prior,sqlite3_get_autocommit(db),executed,elapsed);`)
  bridge['database.c']=c
}
