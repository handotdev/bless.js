// Diagnostic build only. No query text, paths, parameters or request fields
// in the trace. Record SQLite's numeric status immediately after an error.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {make,text,here,digest,save,print,replace,hash,area,evidence,label} from './shared.mjs'
import {verifyHost} from './native.mjs'

export function diagnostics(bridge){
  bridge['database.c']=replace(bridge['database.c'],'    int rc=sqlite3_exec(e->db[index],sql,NULL,NULL,NULL);',String.raw`    sqlite3 *conn=e->db[index];
    const int prior=sqlite3_get_autocommit(conn);
    const double started=monotonic_ms();
    int rc=sqlite3_exec(conn,sql,NULL,NULL,NULL);
    const double duration=monotonic_ms()-started;
    if (rc!=SQLITE_OK || duration>75) {
        const int extended=sqlite3_extended_errcode(conn);
        fprintf(stderr,"sql-probe op=exec status=%d extended=%d setup=%d before=%d after=%d transaction=%d bytes=%zu elapsed=%.3f\n",
            rc,extended,e->opening_db,prior,sqlite3_get_autocommit(conn),
            sqlite3_txn_state(conn,NULL),strlen(sql),duration);
    }`)
  bridge['database.c']=replace(bridge['database.c'],'    if (JS_HasException(ctx)) return JS_EXCEPTION;',String.raw`    fprintf(stderr,"sql-probe op=error status=%d\n",code);
    if (JS_HasException(ctx)) return JS_EXCEPTION;`)
}

export async function experiment(tag,target,kind='observe'){
  const base=join(here,'native.mjs')
  const run=make(join(area,'db-build',label(tag)))
  let body=text(base).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(base)).href+"'")
  const diagnostic=import.meta.filename
  let extra=''
  if(kind!=='observe'){
    const patch=join(here,'database.mjs')
    extra='  record('+JSON.stringify(patch)+')\n  database(bridge,'+JSON.stringify(kind)+')\n'
    body="import {database} from '"+pathToFileURL(patch).href+"'\n"+body
  }
  body=diagnostics.toString()+'\n'+body
  body=replace(body,"  delivery(bridge,read,variant)",extra+
    "  record("+JSON.stringify(diagnostic)+")\n  diagnostics(bridge)\n  delivery(bridge,read,variant)")
  body=replace(body,'started,ended:stamp(),run,target,variant,source',
    'started,ended:stamp(),run,target,variant:'+JSON.stringify('diagnostic-'+kind)+',source')
  const script=save(join(run,'probe.mjs'),body)
  const {buildHost}=await import(pathToFileURL(script))
  buildHost(tag,target,'wired')
  const host=verifyHost(tag,target)
  assert.equal(host.variant,'diagnostic-'+kind)
  const r={tag,target,kind,native:digest(base),driver:digest(diagnostic),script:hash(body.replaceAll(here,'<here>')),sha256:host.info.sha256}
  save(join(evidence,'database',tag+'-build.json'),print(r))
}
if(process.argv[1]===import.meta.filename)await experiment(...process.argv.slice(2))
