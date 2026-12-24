// Apply the request-scoped V8 entry point to the common worker. Cancellation,
// the CPU watchdog and database initialization keep their existing owners.
import {replace} from './shared.mjs'

export function directCalls(bridge,read,clock,dispatch){
  if(clock){
    bridge['chromium.cc']=replace(bridge['chromium.cc'],'JSValue JS_NewCFunction(',
      read('clock.cc')+'\nJSValue JS_NewCFunction(')
    bridge['chromium.cc']=replace(bridge['chromium.cc'],'auto fn=v8::Function::New(c->current(),callback,key,len,',
      'auto entry=(!std::strcmp(name,"now")&&len==0)?vessel_now:callback;\n    auto fn=v8::Function::New(c->current(),entry,key,len,')
  }
  if(dispatch){
    bridge['adapter.h']+='\n'+read('dispatch.h')
    bridge['chromium.cc']+='\n'+read('dispatch.cc')
    bridge['worker.c']=replace(bridge['worker.c'],'static void report_error(','void report_error(')
    bridge['engine.h']+='\nvoid report_error(JSContext *, const char *);\n'
    let code=replace(bridge['requests.c'],/static JSValue request_headers\([^]*?(?=void submit_request\()/,read('dispatch.c'))
    code=replace(code,/    JSValue pairs=request_headers\([^]*?    invoke\(e,e->dispatch,6,args\);/,`    struct vessel_field fields_in[VESSEL_MAX_FIELDS];
    int count=request_fields(fields+2,r,fields_in);
    if (count<0) { free(r); reply(m->key,DROP,NULL,0); return; }
    r->input_charge=m->input_charge; m->input_charge=0;
    r->next=e->requests; e->requests=r; ++e->pending;
    e->executing=0;
    int rc=vessel_dispatch(ctx,e->dispatch,r->id,r->route,method,target,fields_in,(size_t)count,
        m->bytes.data+m->head_len+1,m->bytes.size-m->head_len-1);
    end_db_turn(e);
    if (rc<0) report_error(ctx,"JavaScript callback");`)
    bridge['requests.c']=code
  }
}
