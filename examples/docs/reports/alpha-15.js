'use strict'
;(() => {
  const $ = id => document.getElementById(id)
  const data = JSON.parse($('catalog').textContent)
  const { names, panels, versions, titles } = data
  const byId = new Map(panels.map(test => [test.id, test]))
  const families = [...new Set(panels.map(test => test.group))]
  const name = key => names[key] || key
  const sort = values => [...values].sort((a,b) => a-b)
  const q = (values,p) => sort(values)[Math.ceil(values.length*p)-1]
  const mid = values => {
    const xs = sort(values), n = xs.length
    return n ? (xs[Math.floor((n-1)/2)]+xs[Math.floor(n/2)])/2 : null
  }
  const decimal = (n,d=0) => n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
  const signed = (n,d=1) => Math.abs(n)<.5*10**(-d) ? '≈0' : (n>0?'+':'−')+decimal(Math.abs(n),d)
  const percentage = n => signed(n)+'%'
  const shown = (n,k,unit=true) => {
    const [,suffix,d] = titles[k]
    if (n == null) return 'Unavailable'
    const text = n>0 && n<.5*10**(-d) ? '<'+decimal(10**(-d),d) : decimal(n,d)
    return text + (unit ? (suffix==='%'?'':' ')+suffix : '')
  }
  function el(tag, text, className) {
    const node = document.createElement(tag)
    if (text != null) node.textContent = text
    if (className) node.className = className
    return node
  }
  function safeTable(where,headers,rows) {
    const t=el('table'), head=t.createTHead().insertRow(), body=t.createTBody()
    for(const header of headers) {
      const th=el('th',header); th.scope='col'; head.append(th)
    }
    for(const row of rows){
      const tr=body.insertRow()
      row.forEach((datum,i)=>{
        const cell=el(i?'td':'th')
        if(!i)cell.scope='row'
        cell.append(datum instanceof Node?datum:String(datum))
        tr.append(cell)
      })
    }
    $(where).replaceChildren(t)
    return t
  }
  const mark = id => id==='vite-spa'?'vite':id==='pages'?'next':id.startsWith('start')?'start':id.startsWith('router')?'router': ['next','astro','svelte','nuxt','vite'].includes(id)?id:'vessel'
  const icon = id => {
    const span = el('span')
    span.dataset.reportBrand=mark(id);span.setAttribute('aria-hidden','true')
    return span
  }
  function options(id,choices,value) {
    const select = $(id)
    select.replaceChildren(...choices.map(([key,title])=>new Option(title,key)))
    if (choices.some(v=>v[0]===value))select.value=value
    select.disabled = choices.length<2
  }
  function metricOptions(id,fields,key){
    options(id,fields.map(k=>[k,titles[k][0]+' · '+titles[k][1]]),key)
  }
  const field = () => $('measure').value
  const study = () => byId.get($('case').value)
  const includes = (item,k) => Object.hasOwn(item.v,k)
  const eligible = (card,k) => card.items.filter(item=>includes(item,k))
  const better = k => data.increase.includes(k) ? 1 : -1
  function compare(test,ref,k) {
    const x=test.v[k], y=ref.v[k]
    const rel=y.every(n=>n>0)
    const diff=x.map((v,i)=>v-y[i])
    const delta=diff.map((v,i)=>better(k)*v*(rel?100/y[i]:1))
    const estim=mid(delta)
    const show=rel?percentage:n=>signed(n,titles[k][2])+' '+titles[k][1]
    const wins=delta.filter(v=>v>0).length
    const ties=delta.filter(v=>v===0).length
    const early=mid(delta.slice(0,Math.floor(delta.length/2)))
    const late=mid(delta.slice(Math.floor(delta.length/2)))
    const omit=delta.map((_,i)=>mid(delta.filter((_,j)=>i!==j)))
    const order=s=>delta.filter((_,i)=>Math.sign(test.position[i]-ref.position[i])===s)
    return {estim,delta,rel,wins,ties,early,late,omit,show,first:order(-1),last:order(1),diff}
  }
  const chosen = (id,k,card) => card.items.find(item=>item.id===id && includes(item,k))
  function comparison(bar=study(),k=field(),a=$('subject').value,b=$('peer').value){
    const x=chosen(a,k,bar),y=chosen(b,k,bar)
    if (!x||!y||x===y)return null
    return {x,y,...compare(x,y,k)}
  }
  function permalink(){
    return '#trials?'+new URLSearchParams({test:study().id,metric:field(),a:$('subject').value,b:$('peer').value,order:$('sort').value})
  }
  function activate(test,metric,subject,peer){
    if (!test) return
    $('family').value=test.group
    const group=panels.filter(d=>d.group===test.group)
    options('case',group.map(d=>[d.id,d.name+' · '+d.axis]),test.id)
    metricOptions('measure',test.fields,metric)
    const items=eligible(test,field()), entries=items.map(item=>[item.id,name(item.id)])
    options('subject',entries,entries.some(e=>e[0]===subject)?subject:test.primary)
    const a=$('subject').value
    const remaining=entries.filter(([id])=>id!==a)
    const edition=test.id.startsWith('alpha17-')?'17':'16'
    const matches = {default16:'default15',default17:'default15',default15:'default'+edition,
      single16:'single15',single17:'single15',single15:'single'+edition,
      direct16:'direct15',direct17:'direct15',direct15:'direct'+edition,
      export15:'export14','current-blood':'prior-blood','current-node':'prior-node',standalone:'prior',default:'previous',actions:'api','0.2.0-alpha.15':'0.2.0-alpha.14'}
    const fallback=test.group==='Servers'||test.group==='Browser'||test.group==='Storefront'||test.group==='Development'||test.group==='Builds'?'next':matches[a]
    const selected=[peer,fallback,matches[a],'next','standalone'].find(x=>remaining.some(([id])=>id===x))
    options('peer',remaining,selected)
    render()
  }
  function barList(test,k,a,b){
    const items=eligible(test,k)
    const omitted=test.items.filter(d=>!includes(d,k)).map(item=>name(item.id))
    $('omitted').hidden=!omitted.length
    $('omitted').textContent=omitted.length?'Incomplete coverage for this measurement · '+omitted.join(', '):''
    const high=better(k)===1
    const maximum=Math.max(...items.flatMap(d=>d.v[k]))
    const width=v=>(maximum?100*v/maximum:0)+'%'
    const median=t=>mid(t.v[k])
    if($('sort').value==='performance')items.sort((x,y)=>better(k)*(median(y)-median(x)))
    $('caption').textContent=titles[k][0]
    $('direction').textContent=high?'Higher is better':'Lower is better'
    const counts=test.requests?[decimal(test.requests)+' timed requests',test.items.length+' configurations']:[]
    $('design').textContent=[test.name,test.axis,test.n+' '+test.unit,...counts].join(' · ')
    $('bars').replaceChildren(...items.map(d=>{
      const line=el('div',null,'bar'+(d.id===a?' focus':d.id===b?' ref':''))
      line.dataset.server=d.id
      const label=el('span',null,'name'),title=el('span',name(d.id))
      const version=versions[d.id]
      if(version)title.append(el('small','v'+version))
      label.append(icon(d.id),title)
      const track=el('span',null,'track'),fill=el('b')
      track.setAttribute('aria-hidden','true')
      fill.style.width=width(median(d));track.append(fill)
      d.v[k].forEach((v,i)=>{
        const dot=el('i');dot.style.left=width(v)
        dot.title='Round '+(i+1)+' · '+shown(v,k)
        track.append(dot)
      })
      line.append(label,track,el('span',shown(median(d),k),'value'))
      return line
    }))
  }
  function plot({delta,show,estim}){
    const w=720,h=146,n=delta.length,max=Math.max(0.000001,...delta.map(Math.abs)),y=n=>63-53*n/max,step=(w-24)/n
    const frame=document.createElementNS('http://www.w3.org/2000/svg','svg')
    frame.setAttribute('viewBox','0 0 '+w+' '+h)
    function add(tag,attrs,text){
      const node=document.createElementNS(frame.namespaceURI,tag)
      for(const [a,v] of Object.entries(attrs))node.setAttribute(a,v)
      if(text)node.textContent=text
      frame.append(node)
      return node
    }
    add('line',{x1:0,x2:w,y1:y(0),y2:y(0),stroke:'var(--bar)'})
    delta.forEach((v,i)=>{
      const x=12+(i+.5)*step
      const top=Math.min(y(0),y(v))
      const point=add('rect',{x:x-step*.32,y:top,width:step*.64,height:Math.max(Math.abs(y(0)-y(v)),1),fill:v>0?'var(--accent)':'var(--bar)'})
      const title=document.createElementNS(frame.namespaceURI,'title')
      title.textContent='Round '+(i+1)+' · '+show(v);point.append(title)
      if(n<=20||i%2===0)add('text',{x,y:140,fill:'var(--muted)','text-anchor':'middle','font-size':16},String(i+1))
    })
    add('line',{x1:0,x2:w,y1:y(estim),y2:y(estim),stroke:'var(--ink)','stroke-dasharray':'6 5','stroke-width':1.5})
    $('plot').replaceChildren(frame)
  }
  function render(){
    const card=study(), k=field(), a=$('subject').value,b=$('peer').value
    $('what').textContent=card.note
    barList(card,k,a,b)
    const stats=comparison()
    if(!stats)throw new Error('Incomplete selection '+card.id+' '+k)
    const {x,y,delta,estim,show,rel,wins,ties,early,late,omit,first,last}=stats
    $('result-label').textContent=name(a)+' vs. '+name(b)
    const med=(values)=>shown(mid(values),k)
    const n=delta.length
    $('paired').replaceChildren(...[
      [show(estim),rel?'Median paired change':'Absolute advantage'],
      [wins+' / '+n,'Favorable rounds'+(ties?' · '+ties+' tied':'')],
      [show(q(delta,.25))+' to '+show(q(delta,.75)),'Middle half of changes']
    ].map(([number,caption])=>{
      const div=el('div');div.append(el('strong',number),el('small',caption));return div
    }))
    $('interpretation').textContent=name(a)+' had a median of '+med(x.v[k])+' versus '+med(y.v[k])+' for '+name(b)+'. '+
      (rel?'Positive values favor '+name(a)+'. ':'A zero reference makes a percentage undefined. Positive differences favor '+name(a)+'. ')+
      'Bars show each round. The dashed line marks the median change.'
    plot(stats)
    $('sensitivity').textContent='First half '+show(early)+', second half '+show(late)+'. Leaving out any one round gives a median from '+show(Math.min(...omit))+' to '+show(Math.max(...omit))+'.'+
      (first.length&&last.length?' When measured earlier in a round, the selected configuration had a change of '+show(mid(first))+' ('+first.length+' rounds), versus '+show(mid(last))+' when measured later ('+last.length+').':'')
    safeTable('rows',['Round',name(a),name(b),rel?'Improvement':'Advantage','Tested earlier'],
        delta.map((d,i)=>[i+1,shown(x.v[k][i],k),shown(y.v[k][i],k),show(d),
        x.position[i]===y.position[i]?'Unspecified':name(x.position[i]<y.position[i]?a:b)]))
    $('source').textContent='Series · '+card.source
    $('permalink').href=permalink()
  }
  function onLink(){
    const path=location.hash
    if(path.startsWith('#trials?')){
      const params=new URLSearchParams(path.slice(path.indexOf('?')+1))
      $('sort').value=params.get('order')==='roster'?'roster':'performance'
      activate(byId.get(params.get('test'))||panels[0],params.get('metric'),params.get('a'),params.get('b'))
      $('trials').scrollIntoView()
    }
  }
  function release(){
    const mode=$('delta-mode').value,key=$('delta-what').value,view=$('delta-detail').value
    const stand=mode==='standalone', other=stand?'prior':mode==='current-blood'?'prior-blood':'prior-node'
    const mac=stand?'mac-catalog':'mac-paths'
    const primary=panels.filter(row=>row.id.startsWith(mac+'-')||(stand && row.id.startsWith('mac-shop-shop-')))
    const rows=[]
    let missing=0
    function cell(card){
      if (!card || !card.fields.includes(key)){missing++;return 'No block'}
      const stats=comparison(card,key,mode,other)
      if(!stats)return 'No comparison'
      const {x,y,delta,estim,wins,show}=stats
      if(view==='wins')return wins+' / '+delta.length
      if(view==='level')return shown(mid(y.v[key]),key)+' → '+shown(mid(x.v[key]),key)
      if(view==='range')return show(q(delta,.25))+' to '+show(q(delta,.75))
      return show(estim)
    }
    for(const card of primary){
      const link=el('a',card.axis);link.href='#trials'
      link.addEventListener('click',()=>activate(card,key,mode,other))
      rows.push([link,cell(card),cell(byId.get(card.id.replace(/^mac-/,'linux-')))])
    }
    const t=safeTable('deltas',['Workload','macOS','Linux ARM64 VM'],rows)
    for (const td of t.querySelectorAll('td')){
      if(td.textContent.startsWith('+'))td.className='gain'
      if(td.textContent.startsWith('−'))td.className='loss'
    }
    $('delta-note').textContent=(stand?'Standalone uses one embedded V8 worker. ':mode==='current-node'?'A repeat file request changed from 200 to 304 on direct Node. The latter skips the response body. ':'The default server uses Blood for transport and Node for rendering. ')+
     (missing?'Some single-client and large SVG blocks ran only on macOS. ':'')+'Select any workload for its macOS rounds.'
  }
  function downloadCsv(lines,filename){
    const a=document.createElement('a')
    const csv=lines.map(c=>c.map(d=>'"'+String(d).replaceAll('"','""')+'"').join(',')).join('\r\n')+'\r\n'
    a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
    a.download=filename
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
  function overview(){
    const table=$('score'),control=$('score-order'),body=table.tBodies[0],rows=[...body.rows]
    const sort=()=>{
      const index=Number(control.value)+1
      const value=r=>Number(r.cells[index].dataset.value)
      const ordered=[...rows].sort((a,b)=>value(a)-value(b))
      for(const cell of table.tHead.rows[0].cells){
        if(cell.cellIndex===index)cell.setAttribute('aria-sort','ascending')
        else cell.removeAttribute('aria-sort')
      }
      for(const element of table.querySelectorAll('[data-key]'))element.classList.toggle('selected-column',element.cellIndex===index)
      for(const row of ordered)body.append(row)
      table.classList.add('sortable')
    }
    for(const link of body.querySelectorAll('a[data-panel]')){
      const {panel,field,primary,peer}=link.dataset
      link.setAttribute('href','#trials?'+new URLSearchParams({test:panel,metric:field,a:primary,b:peer,order:'performance'}))
      link.addEventListener('click',event=>{
        if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&link.hash===location.hash)onLink()
      })
    }
    control.onchange=sort
    sort()
    $('score-export').onclick=()=>{
      const header=['configuration','version','linux_html_p50_ms','linux_html_p95_ms','linux_shop_p50_ms','mac_external_js_gzip_kB','mac_clean_build_s','mac_warm_click_ms']
      const grid=Array.from(body.rows,r=>[r.dataset.title,r.dataset.version,...Array.from(r.cells).slice(1).map(c=>c.dataset.value)])
      downloadCsv([header,...grid],'vessel-alpha15-local-comparison.csv')
    }
  }
  function controls(){
    if(!data.controls)return
    const {groups,labels,peers}=data.controls
    const schedule=['Original','Repeat 1','Repeat 2']
    options('control-case',groups.map(r=>[r.key,r.label]),'ssr-32')
    const select=()=>groups.find(group=>group.key===$('control-case').value)
    const update=()=>{
      const section=select(), k=$('control-field').value, mode=$('control-mode').value
      const series=section.sessions.map(({id,keys})=>({id,keys,card:byId.get(id)}))
      const summary=series.map(s=>shown(mid(chosen(s.keys[mode],k,s.card).v[k]),k))
      $('control-reading').textContent=labels[mode]+' · '+titles[k][0]+' · '+summary.join(' / ')+'. '+
        (better(k)>0?'The percentages show extra throughput.':'The percentages show reductions against each peer.')
      const results=peers.map(peer=>{
        const line=[labels[peer]]
        for(const [index,{id,keys,card}]of series.entries()){
          const a=keys[mode],b=keys[peer]
          const {estim,show}=comparison(card,k,a,b)
          const link=el('a',show(estim))
          link.dataset.peer=peer
          link.dataset.effect=String(estim)
          link.setAttribute('aria-label',[labels[peer],schedule[index],show(estim),'see matched rounds'].join(', '))
          link.href='#trials?'+new URLSearchParams({test:id,metric:k,a,b,order:'performance'})
          link.addEventListener('click',event=>{
            if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey&&link.hash===location.hash)onLink()
          })
          line.push(link)
        }
        return line
      })
      safeTable('control-grid',['Peer',...schedule],results)
    }
    const refresh=()=>{
      metricOptions('control-field',select().metrics,$('control-field').value)
      update()
    }
    $('control-mode').onchange=$('control-field').onchange=update
    $('control-case').onchange=refresh
    refresh()
  }
  function start(){
    overview()
    controls()
    options('family',families.map(v=>[v,v]),'Servers')
    activate(byId.get('linux-catalog-ssr-32')||panels[0])
    $('family').onchange=()=>activate(panels.find(t=>t.group===$('family').value))
    $('case').onchange=()=>activate(study(),field(),$('subject').value,$('peer').value)
    $('measure').onchange=()=>activate(study(),field(),$('subject').value,$('peer').value)
    $('subject').onchange=()=>activate(study(),field(),$('subject').value,$('peer').value)
    $('peer').onchange=$('sort').onchange=render
    $('export').onclick=()=>{
      const test=study(),k=field(),items=eligible(test,k)
      const lines=[['panel','measurement','unit','configuration','round','position','value']]
      for(const row of items)row.v[k].forEach((v,i)=>lines.push([test.id,k,titles[k][1],row.id,i+1,row.position[i]||'',v]))
      downloadCsv(lines,test.id+'-'+k+'.csv')
    }
    document.querySelectorAll('[data-panel]:not(#score a)').forEach(a=>a.addEventListener('click',()=>activate(byId.get(a.dataset.panel),a.dataset.field,a.dataset.primary,a.dataset.peer)))
    $('platform').onchange=$('page').onchange=sizes
    metricOptions('delta-what',['p50_ms','p95_ms','p99_ms','valid_per_second','cpu_us','rss_mib'],'p50_ms')
    for(const id of ['delta-mode','delta-what','delta-detail'])$(id).onchange=release
    release()
    $('integrity').textContent=data.npm.framework.integrity
    window.addEventListener('hashchange',onLink)
    sizes();coverage();onLink()
  }
  function sizes(){
    const bytes=n=>decimal(+n)
    const mb=n=>decimal(+n/1e6,2)
    safeTable('archives',['Package','Archive · B','Unpacked · B'],[...data.history.map(p=>[p.name+'@'+p.version,bytes(p.compressed),bytes(p.unpacked)]),
        [data.npm.generator.name+'@'+data.npm.generator.version,bytes(data.npm.generator.size),'Generator'],
        ...Object.values(data.npm.runtimes).map(p=>[p.name+'@'+p.version,bytes(p.size),'Optional'])])
    const test=byId.get('browser-paired-'+$('page').value)
    const platform=$('platform').value
    const rows=data.inventory.filter(row=>row.target===platform)
    const browser=(item,k)=>item?decimal(mid(item.v[k])/1000,2):'No visit'
    const compact=rows.map(r=>{
      const label=el('span',null,'with-icon')
      label.append(icon(r.server),name(r.server)+' · '+r.version)
      const item=test.items.find(x=>x.id===r.server)
      return [label,mb(r.compressed),r.archives?mb(r.archives):'Pending',mb(r.installed),mb(r.built),browser(item,'js_gzip'),browser(item,'html_gzip')]
    })
    safeTable('sizes-table',['Configuration','Package MB','All archives MB','Installed MB','Output MB','JS kB','HTML kB'],compact)
    safeTable('native',['Platform · version','File MB','Host MB','Application + metadata MB','Gzip MB'],
      data.native.map(x=>[x.target+' · '+x.version,mb(x.bytes),mb(x.host),mb(x.payload_and_metadata),mb(x.gzip)]))
  }
  function coverage() {
    const results=data.status['dev-catalog']
    if(!results)return
    const header=el('h3','Development checks'),scroll=el('div',null,'scroll')
    scroll.id='coverage-table';scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Development validation coverage')
    $('coverage').replaceChildren(header,el('p','Each launch attempts ten updates. A changed heading alone does not establish that the document, filter and counter survived.'),scroll)
    const cohorts=[['dev-catalog','100 pages'],['dev-ready','Ready signal'],['dev-large','1,000 pages']]
    safeTable('coverage-table',['Schedule','Configuration','Verified clicks','Edits observed','State kept','Complete sequences'],
      cohorts.flatMap(([source,label])=>Object.entries(data.status[source]||{}).map(([id,row])=>[label,name(id),row.click_ok+' / 12',row.edits,row.retained,row.valid_series+' / 12'])))
  }
  start()
})()
