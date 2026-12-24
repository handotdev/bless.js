// Synchronous SQLite lives on the VM thread only. Each JS database owns one
// checked table index. Each query owns its statement until it is finalized
// or returned to a bounded idle pool. No extension loader is linked.
#include "engine.h"
#include <limits.h>
#include <math.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

// A transaction on a synchronous connection must never leak into the next
// callback on this isolate. Most turns don't touch SQLite at all.
_Static_assert(MAX_DATABASES <= 32, "one bit per database");
// Small, worker-local pool of idle parameterized statements. A slot never
// owns an active cursor or previous bindings. SQLite invalidates and
// recompiles v3 statements on a schema change. Never share across handles.
void forget_statements(struct engine *e,sqlite3 *db) {
    for (int i=0;i<MAX_STATEMENTS;i++) {
        sqlite3_stmt *s=e->statements[i];
        if (!s || sqlite3_db_handle(s)!=db) continue;
        e->statements[i]=NULL;
        sqlite3_finalize(s);
    }
}
static sqlite3_stmt *borrow(struct engine *e,sqlite3 *db,const char *sql,int *slot) {
    for (int i=0;i<MAX_STATEMENTS;i++) {
        sqlite3_stmt *s=e->statements[i];
        if (!s || sqlite3_db_handle(s)!=db) continue;
        const char *saved=sqlite3_sql(s);
        if (!saved || strcmp(saved,sql)) continue;
        ++e->db_reuses;
        *slot=i;
        e->statements[i]=NULL;
        return s;
    }
    return NULL;
}
static int release_statement(struct engine *e,sqlite3_stmt *s,int slot,bool reusable) {
    if (!s || !reusable) return sqlite3_finalize(s);
    // A single row from INSERT RETURNING does not prove commit. Both
    // reset and finalize can report an error after a successful step.
    int rc=sqlite3_reset(s);
    if (rc==SQLITE_OK) rc=sqlite3_clear_bindings(s);
    if (rc!=SQLITE_OK) { sqlite3_finalize(s); return rc; }
    if (sqlite3_stmt_status(s,SQLITE_STMTSTATUS_MEMUSED,0)>65536) return sqlite3_finalize(s);
    if (slot<0) slot=(int)(e->next_statement++ % MAX_STATEMENTS);
    sqlite3_finalize(e->statements[slot]);
    e->statements[slot]=s;
    return SQLITE_OK;
}
static int64_t current_request(struct engine *e) {
#ifdef VESSEL_CONTINUATIONS
    return vessel_context(e->ctx);
#else
    return e->executing;
#endif
}
#ifdef VESSEL_CONTINUATIONS
static void checkpoint(void *opaque) {
    end_db_turn(opaque);
}
#endif
static void track_transaction(struct engine *e, int i) {
    const uint32_t bit=1u<<i;
    if (sqlite3_get_autocommit(e->db[i])) e->db_transactions &= ~bit;
    else {
        if (!e->db_transactions) {
            e->db_owner=current_request(e);
#ifdef VESSEL_CONTINUATIONS
            // V8 can drain several await continuations in a single host
            // checkpoint. Guard the next one even if no I/O takes place.
            vessel_after_turn(e->ctx,checkpoint,e);
#endif
        }
        e->db_transactions |= bit;
    }
}
void end_db_turn(struct engine *e) {
    if (!e->db_transactions) return;
    for (struct request *r=e->requests;r;r=r->next) {
        if (r->id!=e->db_owner || r->unfinished) continue;
        r->unfinished=true;
        report_fault(e,r,0,6,0,0);
    }
    for (int i=0;i<MAX_DATABASES;++i) {
        if (!(e->db_transactions & (1u<<i))) continue;
        sqlite3 *db=e->db[i];
        if (sqlite3_exec(db,"ROLLBACK",NULL,NULL,NULL)!=SQLITE_OK) {
            // Never reuse a connection if cleanup itself failed. Keep its
            // handle reserved so another open cannot alias a stale JS object.
            ++e->db_errors;
            forget_statements(e,db);
            sqlite3_close_v2(db);
            e->db[i]=NULL;
            e->db_timeout[i]=-1;
        }
        ++e->db_rollbacks;
    }
    e->db_transactions=0;
    e->db_owner=0;
}
// A different request may already have a queued continuation. It cannot
// join an abandoned transaction. Likewise the owner must never resume a
// failed transaction with writes that silently run in autocommit mode.
static bool permitted(struct engine *e) {
    int64_t owner=current_request(e);
    if (e->db_transactions && e->db_owner!=owner) end_db_turn(e);
    if (!owner) return true; // worker initialization
    for (struct request *r=e->requests;r;r=r->next)
        if (r->id==owner) return !r->unfinished;
    // The client went away or a deadline expired. Code that ignores its
    // abort signal cannot resume writing through this stale continuation.
    return false;
}

static int deadline(void *opaque) { return expired(opaque); }

// The connection option bounds synchronous waits. Let SQL override it
// within the same range. Leave SQLite's normal busy handler in place for
// this connection thereafter, including for multi-statement exec calls.
static int watch_timeout(void *opaque,int op,const char *name,const char *arg,
                         const char *schema,const char *origin) {
    (void)schema; (void)origin;
    if (op!=SQLITE_PRAGMA || !name || !arg || sqlite3_stricmp(name,"busy_timeout")) return SQLITE_OK;
    if (!*arg || arg[strspn(arg,"0123456789")] || strtol(arg,NULL,10)>1500) return SQLITE_DENY;
    *(bool *)opaque=true;
    return SQLITE_OK;
}

// Brief overlapping WAL writes often finish in less than one millisecond.
// Let SQLite retry the lock, never the statement or the user's callback.
// Start the clock on first contention. Keep the same ceiling through the
// final reset, even if SQLite encounters a different lock in the meantime.
struct lock_wait { struct engine *engine; int ms; double until; };
static int wait_for_write(void *opaque,int count) {
    struct lock_wait *w=opaque;
    if (expired(w->engine)) return 0;
    const double now=monotonic_ms();
    if (!w->until) w->until=fmin(w->engine->wall_deadline,now+w->ms);
    const long ns=count<7 ? (50000L<<count) : 6400000L;
    if (now+ns/1.0e6>=w->until) return 0;
    const struct timespec pause={.tv_nsec=ns};
    nanosleep(&pause,NULL);
    return monotonic_ms()<w->until && !expired(w->engine);
}

static int handle(JSContext *ctx, JSValueConst arg, bool cleanup) {
    struct engine *e = JS_GetContextOpaque(ctx);
    if (!permitted(e) && !cleanup) {
        JS_ThrowPlainError(ctx,"SQLite request ended or transaction crossed a synchronous boundary");
        return -1;
    }
    int32_t index;
    if (!JS_IsNumber(arg) || JS_ToInt32(ctx,&index,arg) || index<0 || index>=MAX_DATABASES || !e->db[index]) {
        JS_ThrowTypeError(ctx,"Invalid SQLite database");
        return -1;
    }
    return index;
}
static JSValue sql_error(JSContext *ctx, int code) {
    if (JS_HasException(ctx)) return JS_EXCEPTION;
    struct engine *e=JS_GetContextOpaque(ctx);
    if ((code & 255)==SQLITE_BUSY) ++e->db_busy; else ++e->db_errors;
    const char *message=sqlite3_errstr(code);
    JS_ThrowPlainError(ctx,"SQLite: %s",message);
    JSValue error=JS_GetException(ctx);
    if (JS_SetPropertyStr(ctx,error,"code",JS_NewString(ctx,"ERR_SQLITE_ERROR"))<0 ||
        JS_SetPropertyStr(ctx,error,"errcode",JS_NewInt32(ctx,code))<0 ||
        JS_SetPropertyStr(ctx,error,"errstr",JS_NewString(ctx,message))<0) {
        JS_FreeValue(ctx,error);
        return JS_EXCEPTION;
    }
    return JS_Throw(ctx,error);
}
static int open_database(const char *path, sqlite3 **db) {
    int flags=SQLITE_OPEN_READWRITE|SQLITE_OPEN_CREATE|SQLITE_OPEN_NOMUTEX|SQLITE_OPEN_NOFOLLOW;
    const char *slash=strrchr(path,'/');
    if (!slash) return sqlite3_open_v2(path,db,flags,NULL);
    // Darwin's /tmp and /var are directory aliases. Canonicalize only the
    // parent. SQLite itself still rejects a symlink as the database file.
    if (!slash[1] || strlen(path)>=PATH_MAX) return SQLITE_CANTOPEN;
    char parent[PATH_MAX],resolved[PATH_MAX];
    size_t n=slash==path ? 1 : (size_t)(slash-path);
    memcpy(parent,path,n);
    parent[n]=0;
    if (!realpath(parent,resolved)) return SQLITE_CANTOPEN;
    size_t end=strlen(resolved);
    if (end==1 && resolved[0]=='/') --end;
    if (end+strlen(slash)>=sizeof resolved) return SQLITE_CANTOPEN;
    strcpy(resolved+end,slash);
    return sqlite3_open_v2(resolved,db,flags,NULL);
}
static NATIVE(db_open) {
    REQUIRE(2);
    struct engine *e = JS_GetContextOpaque(ctx);
    if (!permitted(e)) return JS_ThrowPlainError(ctx,"SQLite request ended or transaction crossed a synchronous boundary");
    int index=0;
    while (index<MAX_DATABASES && (e->db[index] || e->db_timeout[index]<0)) ++index;
    if (index==MAX_DATABASES) return JS_ThrowRangeError(ctx,"Too many open SQLite databases");
    int32_t timeout;
    if (JS_ToInt32(ctx,&timeout,argv[1])) return JS_EXCEPTION;
    if (timeout<0 || timeout>1500) return JS_ThrowRangeError(ctx,"Use a SQLite timeout from 0 to 1500 ms");
    size_t n;
    const char *path=JS_ToCStringLen(ctx,&n,argv[0]);
    if (!path) return JS_EXCEPTION;
    sqlite3 *db=NULL;
    int rc = n && n==strlen(path) ? open_database(path,&db) : SQLITE_CANTOPEN;
    JS_FreeCString(ctx,path);
    if (rc==SQLITE_OK) rc=sqlite3_extended_result_codes(db,1);
    if (rc==SQLITE_OK) rc=sqlite3_busy_timeout(db,timeout);
    e->db_manual_timeout[index]=false;
    if (rc==SQLITE_OK) rc=sqlite3_set_authorizer(db,watch_timeout,&e->db_manual_timeout[index]);
    if (rc==SQLITE_OK) rc=sqlite3_db_config(db,SQLITE_DBCONFIG_ENABLE_FKEY,1,NULL);
    if (rc!=SQLITE_OK) {
        if (db) sqlite3_close_v2(db);
        return sql_error(ctx,rc);
    }
    sqlite3_progress_handler(db,2000,deadline,e);
    sqlite3_limit(db,SQLITE_LIMIT_LENGTH,MAX_BYTES);
    sqlite3_limit(db,SQLITE_LIMIT_SQL_LENGTH,1024*1024);
    e->db[index]=db;
    e->db_timeout[index]=timeout;
    return JS_NewInt32(ctx,index);
}
static NATIVE(db_close) {
    REQUIRE(1);
    struct engine *e=JS_GetContextOpaque(ctx);
    int index=handle(ctx,argv[0],true);
    if (index<0) return JS_EXCEPTION;
    forget_statements(e,e->db[index]);
    int rc=sqlite3_close_v2(e->db[index]);
    if (rc!=SQLITE_OK) return sql_error(ctx,rc);
    e->db[index]=NULL;
    e->db_transactions &= ~(1u<<index);
    return JS_UNDEFINED;
}
static NATIVE(db_transaction) {
    REQUIRE(1);
    struct engine *e=JS_GetContextOpaque(ctx);
    int index=handle(ctx,argv[0],true);
    if (index<0) return JS_EXCEPTION;
    return JS_NewBool(ctx,!sqlite3_get_autocommit(e->db[index]));
}

// A journal-mode transition can return BUSY immediately, even with SQLite's
// busy timeout set. This one idempotent statement is the entire retry surface.
// It is safe across independent processes. Never replay caller SQL, subqueries,
// transactions, or a connection's existing read snapshot.
static NATIVE(db_wal) {
    REQUIRE(1);
    struct engine *e=JS_GetContextOpaque(ctx);
    int index=handle(ctx,argv[0],false);
    if (index<0) return JS_EXCEPTION;
    sqlite3 *db=e->db[index];
    const int timeout=e->db_timeout[index];
    const double until=fmin(e->wall_deadline,monotonic_ms()+timeout);
    int rc,wait=1;
    bool changed=false;
    for (;;) {
        rc=sqlite3_exec(db,"PRAGMA journal_mode=WAL",NULL,NULL,NULL);
        if ((rc & 255)!=SQLITE_BUSY || !sqlite3_get_autocommit(db) || !timeout ||
            e->db_manual_timeout[index] || expired(e)) break;
        double left=until-monotonic_ms();
        if (left<=wait) break;
        struct timespec pause={.tv_nsec=wait*1000000L};
        nanosleep(&pause,NULL);
        left=until-monotonic_ms();
        if (left<1 || expired(e)) break;
        rc=sqlite3_busy_timeout(db,(int)left);
        if (rc!=SQLITE_OK) break;
        changed=true;
        ++e->db_retries;
        if (wait<16) wait*=2;
    }
    if (changed) sqlite3_busy_timeout(db,timeout);
    if (rc!=SQLITE_OK) return sql_error(ctx,rc);
    return JS_UNDEFINED;
}

static NATIVE(db_exec) {
    REQUIRE(2);
    struct engine *e=JS_GetContextOpaque(ctx);
    int index=handle(ctx,argv[0],false);
    if (index<0) return JS_EXCEPTION;
    const char *sql=JS_ToCString(ctx,argv[1]);
    if (!sql) return JS_EXCEPTION;
    int rc=sqlite3_exec(e->db[index],sql,NULL,NULL,NULL);
    track_transaction(e,index);
    JS_FreeCString(ctx,sql);
    if (rc!=SQLITE_OK) return sql_error(ctx,rc);
    return JS_UNDEFINED;
}

static int bind_value(JSContext *ctx, sqlite3_stmt *stmt, int index, JSValueConst val) {
    if (JS_IsNull(val)) return sqlite3_bind_null(stmt,index);
    if (JS_IsString(val)) {
        size_t n;
        const char *data=JS_ToCStringLen(ctx,&n,val);
        if (!data) return SQLITE_NOMEM;
        int rc=sqlite3_bind_text64(stmt,index,data,n,SQLITE_TRANSIENT,SQLITE_UTF8);
        JS_FreeCString(ctx,data);
        return rc;
    }
    if (JS_IsNumber(val)) {
        double d;
        if (JS_ToFloat64(ctx,&d,val)) return SQLITE_MISMATCH;
        if (isfinite(d) && fabs(d)<=9007199254740991.0 && trunc(d)==d)
            return sqlite3_bind_int64(stmt,index,(sqlite3_int64)d);
        return sqlite3_bind_double(stmt,index,d);
    }
    if (JS_IsObject(val)) {
        size_t n;
        const uint8_t *data=JS_GetUint8Array(ctx,&n,val);
        if (!data && JS_HasException(ctx)) return SQLITE_MISMATCH;
        return sqlite3_bind_blob64(stmt,index,data ? data : (const uint8_t *)"",n,SQLITE_TRANSIENT);
    }
    JS_ThrowTypeError(ctx,"SQLite bindings support null, numbers, strings and Uint8Array");
    return SQLITE_MISMATCH;
}
static JSValue number(JSContext *ctx, sqlite3_int64 n) {
    if (n < -9007199254740991LL || n > 9007199254740991LL)
        return JS_ThrowRangeError(ctx,"SQLite integer outside JavaScript safe integer range");
    return JS_NewInt64(ctx,n);
}
static JSValue column(JSContext *ctx, sqlite3_stmt *stmt, int i) {
    switch(sqlite3_column_type(stmt,i)) {
        case SQLITE_INTEGER: return number(ctx,sqlite3_column_int64(stmt,i));
        case SQLITE_FLOAT: return JS_NewFloat64(ctx,sqlite3_column_double(stmt,i));
        case SQLITE_TEXT: {
            const char *text=(const char *)sqlite3_column_text(stmt,i);
            return text ? JS_NewStringLen(ctx,text,(size_t)sqlite3_column_bytes(stmt,i)) : JS_ThrowOutOfMemory(ctx);
        }
        case SQLITE_BLOB: {
            const uint8_t *data=sqlite3_column_blob(stmt,i);
            int n=sqlite3_column_bytes(stmt,i);
            if (!data && n) return JS_ThrowOutOfMemory(ctx);
            return JS_NewUint8ArrayCopy(ctx,data ? data : (const uint8_t *)"",(size_t)n);
        }
        default: return JS_NULL;
    }
}
static JSValue row(JSContext *ctx, sqlite3_stmt *stmt) {
    JSValue obj=JS_NewObjectProto(ctx,JS_NULL);
    if (JS_IsException(obj)) return JS_EXCEPTION;
    for (int i=0;i<sqlite3_column_count(stmt);i++) {
        const char *name=sqlite3_column_name(stmt,i);
        if (!name) { JS_FreeValue(ctx,obj); return JS_ThrowOutOfMemory(ctx); }
        JSValue val=column(ctx,stmt,i);
        if (JS_IsException(val) || JS_SetPropertyStr(ctx,obj,name,val)<0) {
            JS_FreeValue(ctx,obj); return JS_EXCEPTION;
        }
    }
    return obj;
}
static JSValue results(JSContext *ctx, sqlite3_stmt *stmt, sqlite3 *db, const char *mode) {
    int rc;
    if (!strcmp(mode,"run")) {
        do { rc=sqlite3_step(stmt); } while (rc==SQLITE_ROW);
        if (rc!=SQLITE_DONE) return sql_error(ctx,rc);
        JSValue obj=JS_NewObject(ctx);
        JSValue last=number(ctx,sqlite3_last_insert_rowid(db));
        if (JS_IsException(last) || JS_SetPropertyStr(ctx,obj,"lastInsertRowid",last)<0 ||
            JS_SetPropertyStr(ctx,obj,"changes",JS_NewInt64(ctx,sqlite3_changes64(db)))<0) {
            JS_FreeValue(ctx,obj); return JS_EXCEPTION;
        }
        return obj;
    }
    bool all=!strcmp(mode,"all");
    if (!all && strcmp(mode,"get")) return JS_ThrowTypeError(ctx,"Unknown SQLite operation");
    JSValue rows = all ? JS_NewArray(ctx) : JS_UNDEFINED;
    uint32_t i=0;
    while ((rc=sqlite3_step(stmt))==SQLITE_ROW) {
        JSValue value=row(ctx,stmt);
        if (!all) return value;
        if (JS_IsException(value) || JS_SetPropertyUint32(ctx,rows,i++,value)<0) {
            JS_FreeValue(ctx,rows); return JS_EXCEPTION;
        }
    }
    if (rc==SQLITE_DONE) return rows;
    JS_FreeValue(ctx,rows);
    return sql_error(ctx,rc);
}
static NATIVE(db_query) {
    REQUIRE(4);
    struct engine *e=JS_GetContextOpaque(ctx);
    int index=handle(ctx,argv[0],false);
    if (index<0) return JS_EXCEPTION;
    int64_t n;
    if (!JS_IsArray(argv[2]) || JS_GetLength(ctx,argv[2],&n) || n<0 || n>32766)
        return JS_ThrowTypeError(ctx,"Invalid SQL parameters");
    const char *mode=JS_ToCString(ctx,argv[3]);
    const char *sql=JS_ToCString(ctx,argv[1]), *tail=NULL;
    sqlite3 *db=e->db[index];
    const bool reusable=sql && mode && n>0 && strlen(sql)<=4096;
    int slot=-1;
    sqlite3_stmt *stmt=reusable ? borrow(e,db,sql,&slot) : NULL;
    int rc=SQLITE_OK;
    if (!stmt) {
        ++e->db_prepares;
        rc=sql && mode ? sqlite3_prepare_v3(db,sql,-1,reusable ? SQLITE_PREPARE_PERSISTENT : 0,
                                            &stmt,&tail) : SQLITE_ERROR;
        if (rc==SQLITE_OK && (!stmt || tail[strspn(tail," \n\r\t;")])) {
            JS_ThrowTypeError(ctx,"Expected one SQLite statement"); rc=SQLITE_ERROR;
        }
    }
    JS_FreeCString(ctx,sql);
    if (rc==SQLITE_OK && n!=sqlite3_bind_parameter_count(stmt)) rc=SQLITE_RANGE;
    for (int i=0;i<n && rc==SQLITE_OK;++i) {
        JSValue v=JS_GetPropertyUint32(ctx,argv[2],(uint32_t)i);
        rc=bind_value(ctx,stmt,i+1,v);
        JS_FreeValue(ctx,v);
    }
    struct lock_wait wait={.engine=e,.ms=e->db_timeout[index]};
    const bool adaptive=rc==SQLITE_OK && n>0 && wait.ms>0 && !e->db_manual_timeout[index] &&
                        !sqlite3_stmt_readonly(stmt) && sqlite3_get_autocommit(db);
    if (adaptive) rc=sqlite3_busy_handler(db,wait_for_write,&wait);
    JSValue output=rc==SQLITE_OK ? results(ctx,stmt,db,mode) : sql_error(ctx,rc);
    int finish=release_statement(e,stmt,slot,reusable && !JS_IsException(output));
    if (adaptive) sqlite3_busy_timeout(db,wait.ms);
    track_transaction(e,index);
    JS_FreeCString(ctx,mode);
    if (finish!=SQLITE_OK && !JS_IsException(output)) {
        JS_FreeValue(ctx,output);
        return sql_error(ctx,finish);
    }
    return output;
}
void register_database(JSContext *ctx, JSValue obj) {
    register_function(ctx,obj,"dbOpen",db_open,2);
    register_function(ctx,obj,"dbClose",db_close,1);
    register_function(ctx,obj,"dbExec",db_exec,2);
    register_function(ctx,obj,"dbWal",db_wal,1);
    register_function(ctx,obj,"dbTransaction",db_transaction,1);
    register_function(ctx,obj,"dbQuery",db_query,4);
}
