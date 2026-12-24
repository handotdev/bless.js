// Synchronous SQLite lives on the VM thread only. Each JS database owns one
// checked table index. Each query owns and finalizes its statement, including
// exceptions from SQLite or JS conversion. No extension loader is linked.
#include "engine.h"
#include <limits.h>
#include <math.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

// Two simultaneous first opens can race while switching an empty database
// to WAL, before SQLite's ordinary busy handler applies. Serialize only the
// synchronous JS turn that opens a connection. Never keep this lock across
// a pending Promise, and never retry SQL that may already have made writes.
static pthread_mutex_t setup_lock=PTHREAD_MUTEX_INITIALIZER;
static bool begin_db_setup(struct engine *e) {
    if (e->opening_db) return true;
    while (pthread_mutex_trylock(&setup_lock)) {
        if (expired(e)) return false;
        struct timespec pause={.tv_nsec=500000};
        nanosleep(&pause,NULL);
    }
    e->opening_db=true;
    return true;
}
void end_db_setup(struct engine *e) {
    if (e->opening_db) {
        e->opening_db=false;
        pthread_mutex_unlock(&setup_lock);
    }
}

static int deadline(void *opaque) { return expired(opaque); }
static int handle(JSContext *ctx, JSValueConst arg) {
    struct engine *e = JS_GetContextOpaque(ctx);
    int32_t index;
    if (!JS_IsNumber(arg) || JS_ToInt32(ctx,&index,arg) || index<0 || index>=MAX_DATABASES || !e->db[index]) {
        JS_ThrowTypeError(ctx,"Invalid SQLite database");
        return -1;
    }
    return index;
}
static JSValue sql_error(JSContext *ctx, int code) {
    if (JS_HasException(ctx)) return JS_EXCEPTION;
    return JS_ThrowPlainError(ctx,"SQLite: %s",sqlite3_errstr(code));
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
    int index=0;
    while (index<MAX_DATABASES && e->db[index]) ++index;
    if (index==MAX_DATABASES) return JS_ThrowRangeError(ctx,"Too many open SQLite databases");
    int32_t timeout;
    if (JS_ToInt32(ctx,&timeout,argv[1])) return JS_EXCEPTION;
    if (timeout<0 || timeout>1500) return JS_ThrowRangeError(ctx,"Use a SQLite timeout from 0 to 1500 ms");
    if (!begin_db_setup(e)) return sql_error(ctx,SQLITE_BUSY);
    size_t n;
    const char *path=JS_ToCStringLen(ctx,&n,argv[0]);
    if (!path) return JS_EXCEPTION;
    sqlite3 *db=NULL;
    int rc = n && n==strlen(path) ? open_database(path,&db) : SQLITE_CANTOPEN;
    JS_FreeCString(ctx,path);
    if (rc==SQLITE_OK) rc=sqlite3_busy_timeout(db,timeout);
    if (rc==SQLITE_OK) rc=sqlite3_db_config(db,SQLITE_DBCONFIG_ENABLE_FKEY,1,NULL);
    if (rc!=SQLITE_OK) {
        if (db) sqlite3_close_v2(db);
        return sql_error(ctx,rc);
    }
    sqlite3_progress_handler(db,2000,deadline,e);
    sqlite3_limit(db,SQLITE_LIMIT_LENGTH,MAX_BYTES);
    sqlite3_limit(db,SQLITE_LIMIT_SQL_LENGTH,1024*1024);
    e->db[index]=db;
    return JS_NewInt32(ctx,index);
}
static NATIVE(db_close) {
    REQUIRE(1);
    struct engine *e=JS_GetContextOpaque(ctx);
    int index=handle(ctx,argv[0]);
    if (index<0) return JS_EXCEPTION;
    int rc=sqlite3_close_v2(e->db[index]);
    if (rc!=SQLITE_OK) return sql_error(ctx,rc);
    e->db[index]=NULL;
    return JS_UNDEFINED;
}
static NATIVE(db_exec) {
    REQUIRE(2);
    struct engine *e=JS_GetContextOpaque(ctx);
    int index=handle(ctx,argv[0]);
    if (index<0) return JS_EXCEPTION;
    const char *sql=JS_ToCString(ctx,argv[1]);
    if (!sql) return JS_EXCEPTION;
    int rc=sqlite3_exec(e->db[index],sql,NULL,NULL,NULL);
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
    int index=handle(ctx,argv[0]);
    if (index<0) return JS_EXCEPTION;
    int64_t n;
    if (!JS_IsArray(argv[2]) || JS_GetLength(ctx,argv[2],&n) || n<0 || n>32766)
        return JS_ThrowTypeError(ctx,"Invalid SQL parameters");
    const char *mode=JS_ToCString(ctx,argv[3]);
    const char *sql=JS_ToCString(ctx,argv[1]), *tail=NULL;
    sqlite3 *db=e->db[index];
    sqlite3_stmt *stmt=NULL;
    int rc = sql && mode ? sqlite3_prepare_v2(db,sql,-1,&stmt,&tail) : SQLITE_ERROR;
    if (rc==SQLITE_OK && (!stmt || tail[strspn(tail," \n\r\t;")])) {
        JS_ThrowTypeError(ctx,"Expected one SQLite statement"); rc=SQLITE_ERROR;
    }
    JS_FreeCString(ctx,sql);
    if (rc==SQLITE_OK && n!=sqlite3_bind_parameter_count(stmt)) rc=SQLITE_RANGE;
    for (int i=0;i<n && rc==SQLITE_OK;++i) {
        JSValue v=JS_GetPropertyUint32(ctx,argv[2],(uint32_t)i);
        rc=bind_value(ctx,stmt,i+1,v);
        JS_FreeValue(ctx,v);
    }
    JSValue output=rc==SQLITE_OK ? results(ctx,stmt,db,mode) : sql_error(ctx,rc);
    sqlite3_finalize(stmt);
    JS_FreeCString(ctx,mode);
    return output;
}
void register_database(JSContext *ctx, JSValue obj) {
    register_function(ctx,obj,"dbOpen",db_open,2);
    register_function(ctx,obj,"dbClose",db_close,1);
    register_function(ctx,obj,"dbExec",db_exec,2);
    register_function(ctx,obj,"dbQuery",db_query,4);
}
