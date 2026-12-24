// Compare the two synchronous V8 transfers independently over an identical
// compiled Blood listener and the same application payload.
import {replace} from './shared.mjs'
export const transfers=['output','select','combined']
export function delivery(bridge,read,variant){
  if(['select','combined'].includes(variant)){
    let code=replace(bridge['chromium.cc'],'JSValue JS_NewCFunction(',read('select.cc')+'\nJSValue JS_NewCFunction(')
    code=replace(code,'?vessel_now:callback;',`?vessel_now:
        (!std::strcmp(name,"executing")&&len==1)?vessel_select:callback;`)
    bridge['chromium.cc']=code
    bridge['worker.c']+=`
void vessel_executing(JSContext *c, uint32_t request_id) {
    struct engine *e=JS_GetContextOpaque(c);
    e->executing=request_id;
}
`
  }
  if(['output','combined'].includes(variant)){
    bridge['adapter.h']+='\n'+read('output.h')
    bridge['chromium.cc']+='\n'+read('output.cc')
    let code=replace(bridge['requests.c'],'static NATIVE(respond) {',read('output.c')+'\nstatic NATIVE(respond) {')
    code=replace(code,'    bool empty=code==204 || code==304 || code==205;',`    bool empty=code==204 || code==304 || code==205;
    if (!empty && !r->gzip && JS_IsString(argv[3])) {
        if (!complete_text(ctx,&b,argv[3],r->head)) return invalid_response(ctx,&b);
        finish(ctx,r,DONE,&b);
        return JS_UNDEFINED;
    }`)
    bridge['requests.c']=code
  }
}
