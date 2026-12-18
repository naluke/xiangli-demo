import {apply,blank,calculate,cents,check,kinds,label,latest,log,meter,money,paymentText,qty,ratesAt,readings,rows,shift,sum,totals,validMonth} from './core.mjs'
import {load,save,validate} from './store.mjs'
import {sample} from './sample.mjs'
import {csv,roomsFrom} from './csv.mjs'
import {billLines,brand,btn,download,esc,field,grid,hero,icon,meterTitle,moneyText,notify,pair,photo,picture,pill,prices,reportMeters} from './ui.mjs'

const $=selector=>document.querySelector(selector)
const app=$('#app'),panel=$('#panel')
const labels={rooms:'台账',meter:'抄表',bills:'出账',pay:'核销',summary:'汇总'}
const titles={rooms:'房间台账',meter:'水电抄表',bills:'房租出账',pay:'到账核销',summary:'月度汇总'}
let s,rev,month,owner,page,list,stats,filter='',query='',busy=false
const actor=()=>owner?'房东':'楼管'
const menu=()=>owner?Object.keys(labels):['meter','pay']
const tabs=()=>menu().map(k=>btn('page',icon(k)+(k==='pay'&&!owner?'代收登记':labels[k]),page===k?'selected':'',`data-tab="${k}" aria-pressed="${page===k}"`)).join('')
const current=i=>list[Number(i)]
const action=(name,text,i,cls='')=>btn(name,text,cls,'data-i="'+i+'"')
const rowButton=(name,text,i)=>action(name,text+icon('next'),i,'flat')
const at=t=>new Date(t).toLocaleString('zh-CN',{hour12:false})
const ready=x=>!x.bill && x.priced && !x.calc.errors.length
const openPayments=()=>s.payments.filter(p=>p.month===month && p.status==='待确认')
const missing=x=>x.calc.errors.length>0
const status=x=>page==='meter'?(x.bill?'已出账':missing(x)?'待确认':'已抄表'):page==='bills'&&x.bill?'已出账':x.status
const badge=text=>pill(text,['待确认','部分收款','未收'].includes(text)?'warn':text==='待出账'?'blue':'')
function render(reset=false) {
  if(reset){filter='';query='';window.scrollTo(0,0)}
  if(!menu().includes(page))page=menu()[0]
  localStorage.setItem('xiangli-view',JSON.stringify({month,owner,page}))
  list=rows(s,month)
  stats=totals(list,readings(s,month,null))
  const role=s.manager?`<div class="switch">${['房东','楼管'].map(r=>btn('role',r,r===actor()?'selected':'',`aria-pressed="${r===actor()}"`)).join('')}</div>`:''
  const title=page==='pay'&&!owner?'代收登记':titles[page]
  app.innerHTML=`<header><div class="bar">${brand}<nav>${tabs()}</nav><div class="actions">${role}${owner?btn('settings',icon('more'),'square','aria-label="账本设置"'):''}</div></div></header>
    <main><div class="line heading"><h1>${title}</h1><div class="month">
    ${btn('prev',icon('prev'),'square','aria-label="上月"')}
    <label>${icon('calendar')}${month.replace('-',' 年 ')} 月<input type="month" name="month" aria-label="账期" value="${month}"></label>
    ${btn('next',icon('next'),'square','aria-label="下月"')}</div></div>
    ${page==='summary'?summary():overview()+tools()+roomList()}</main>`
  if(s.example) $('.hero small').append(' · 示例楼')
  if(page!=='summary')showRows()
}
function overview() {
  const needs=list.filter(missing).length
  const count=list.filter(ready).length
  if(page==='rooms')return hero('在租房间',[['本月在租',list.length],['台账房号',new Set(s.rooms.map(r=>r.id)).size]],btn('add',icon('plus')+'添加房间','gold'))
  if(page==='meter')return hero(owner?'本月抄表进度':'我的跟进房间',[['读数齐全',list.length-needs],['待确认',needs]],owner?btn('master',icon('meter')+'录总表','gold'):'')
  if(page==='bills')return hero('本月出账进度',[['已出账',stats.issued],['可出账',count],['待确认',needs]],btn('issueAll','批量出账'+icon('arrow'),'gold',count?'':'disabled'))
  if(!owner)return hero('我的跟进房间',[['还需收款',list.filter(x=>x.left>x.pending).length],['待房东确认',openPayments().length]])
  return hero('本月收款进度',[['已收齐',list.filter(x=>x.bill&&!x.left).length],['未收齐',list.filter(x=>x.left).length],['代收待确认',openPayments().length]],btn('multi',icon('plus')+'合并收款','gold',list.some(x=>x.left>x.pending)?'':'disabled'))
}
function tools() {
  if(page==='rooms')return `<div class="tools"><a href="./台账模板.csv" download>${icon('download')}下载模板</a>${btn('import','导入 CSV','flat')}${btn('allRooms','全部台账','flat')}</div>`
  if(page==='bills'){
    const {w,e}=ratesAt(s,month)
    return `<div class="tools"><span>${w===''?'请先设置水电单价':icon('water')+'水 ¥'+esc(w)+'/m³　'+icon('power')+'电 ¥'+esc(e)+'/度'}</span>${btn('rates','设置单价','flat')}</div>`
  }
  if(page==='meter')return '<p>点房号录入读数，可拍照留底。已出账的房间由房东改账。</p>'
  return (owner?openPayments().map(p=>`<section class="box review"><strong>楼管代收 · 待确认</strong><p>${esc(paymentText(p))} · ${at(p.time)}</p><div class="actions">${action('reject','驳回',p.no)}${action('accept','确认到账',p.no,'primary')}</div></section>`).join(''):'<p>按房间登记实际代收款，房东确认后才计入已收。</p>')+
    (owner?'<p>仅列已出账房间。合并收款可将一笔钱分到多间房。</p>':'')
}
function roomList(){
  const options={rooms:[],meter:['全部','待确认','已抄表','已出账'],bills:['全部','待确认','待出账','已出账'],pay:['全部','未收','部分收款','已收齐']}[page]
  return `<section class="box ledger"><div class="line filters"><div class="chips">${options.map(t=>btn('filter',t,(filter||'全部')===t?'selected':'',`aria-pressed="${(filter||'全部')===t}"`)).join('')}</div>
    <label class="search">${icon('search')}<input type="search" placeholder="${owner?'搜索房号或称呼':'搜索房号'}" aria-label="搜索房间" value="${esc(query)}"></label></div><div id="rows"></div></section>`
}
function showRows() {
  const html=list.map((x,i)=>{
    const {id,room,read,bill,calc,left,pending,paid}=x
    if(page==='pay' && !bill || filter && filter!=='全部' && filter!==status(x) || !(id+(owner?room.name:'')).includes(query.trim()))return ''
    let desc='',number='',control='',click='',tag=badge(status(x))
    if(page==='rooms') {
      desc='每月 '+room.day+' 日交租 · 押金 ¥'+esc(room.deposit)
      number='¥'+esc(room.rent)+'/月';tag='';click='edit';control='编辑'
    } else if(page==='meter') {
      desc=calc.errors.map(esc).join(' · ')||'水 '+qty(calc.w.use)+' m³　电 '+qty(calc.e.use)+' 度'
      number=owner?(read.actor||'未录入'):(bill?'应收 '+moneyText(calc.total):'')
      click=bill?(owner?'detail':'viewRead'):'read';control=bill?'查看':'录入'
    } else if(page==='bills') {
      desc=calc.errors.map(esc).join(' · ')||(!x.priced?'请设置单价':esc(calc.note)+' · '+calc.due.slice(5)+' 截止')
      number=missing(x)||!x.priced?'—':moneyText(calc.total)
      click=missing(x)?'read':!x.priced?'rates':'detail';control=missing(x)?'核对':!x.priced?'设置':bill?'账单':'出账'
    } else {
      desc='应收 '+moneyText(calc.total)+(pending?' · 待确认 '+moneyText(pending):'')
      number=left?'欠 '+moneyText(left):moneyText(paid)
      click=left>pending?'collect':'payments';control=click==='collect'?(owner?'已收':'登记'):'记录'
    }
    return `<div class="row" data-i="${i}" data-action="${click}"><div class="room"><i>${icon('door')}</i><div><b>${esc(id)}</b>${owner?'<small>'+esc(room.name)+'</small>':''}</div></div>
      <small class="desc">${desc}</small><strong class="num">${esc(number)}</strong><div class="state">${tag}</div>${rowButton(click,control,i)}</div>`
  }).join('')
  $('#rows').innerHTML=html||`<div class="empty">${icon('rooms')}<p>${!list.length?'本月没有在租房间。'+(owner?'请添加房间、导入台账或切换月份。':'请联系房东或切换月份。'):page==='pay'&&!list.some(x=>x.bill)?'还没有账单，请先由房东出账。':'没有符合条件的房间，请切换筛选或搜索。'}</p>${owner&&!list.length?btn('add','添加房间','primary'):''}</div>`
}
function summary(){
  const {paid,due,left,issued,meters}=stats
  const debts=list.filter(x=>x.left)
  return hero('本月实收（元）',[[ '已收金额',moneyText(paid)]],btn('family',icon('image')+'汇总图','gold'))+
    `<section class="box"><div class="grid"><div><small>应收（元）</small><h2>${moneyText(due)}</h2></div><div><small>欠款（元）</small><h2 class="orange">${moneyText(left)}</h2></div></div><p>已出账 ${issued} / ${list.length} 户，未出账和待确认款未计入实收。</p>${btn('export',icon('download')+'导出月报 CSV','primary')}</section>
    <div class="line"><h2>水电总分表</h2>${btn('master','录总表','flat')}</div>${reportMeters(meters)}
    <h2>还没收齐 · ${debts.length} 户</h2><section class="box">${debts.map(x=>`<div class="line debt"><strong>${esc(x.id+' '+x.room.name)}</strong><b>欠 ${moneyText(x.left)}</b></div>`).join('')||'暂无欠款记录'}
    <p>未出账房间 · ${esc(unissued())}</p></section>`
}
const unissued=()=>list.filter(x=>!x.bill).map(x=>x.id).join('、')||'无'
function modal(title,body,submit='',action='',idx='') {
  const toast=$('#toast')
  document.body.append(toast);toast.textContent=''
  panel.innerHTML=`<div class="line top"><h2>${esc(title)}</h2>${btn('close',icon('close'),'square','aria-label="关闭"')}</div>
    <form data-action="${action}" data-i="${idx}">${body}${submit?`<footer><button class="primary" type="submit">${submit}</button></footer>`:''}</form>`
  if(!panel.open)panel.showModal()
  panel.scrollTop=0
}
function settings() {
  modal('账本设置',`<p>数据和照片仅存在当前浏览器，清理前请先备份。同机切换身份仅用于演示。</p>
  <section class="stack">${btn('toggle',s.manager?'关闭楼管入口':'开启楼管入口')}${btn('history','本月操作记录')}${btn('rates','水电单价')}<a href="calculator.html">独立水电计算器 ${icon('arrow')}</a>
  ${btn('backup',icon('download')+'导出备份')}${btn('restore','导入恢复')}${btn('sample','载入示例数据')}${btn('clear','清空','danger')}</section>`)
}
function editRoom(r={},idx='') {
  modal(r.id?'编辑房间':'添加房间',field('id','房号',r.id,'maxlength="60" required '+(r.id?'readonly':''))+field('name','租客称呼',r.name,'maxlength="60" required')+
    grid(field('rent','月租（元）',r.rent),field('deposit','押金（元）',r.deposit??'0'))+field('day','每月交租日',r.day||'5','inputmode="numeric"')+
    grid(field('in','入住日期',r.in,'type="date"'),field('out','退租日期',r.out,'type="date"'))+
    '<p>日期可留空。新建时可按入住日补以前月份，修改从 '+month+' 生效。已出账单请作废重出。</p>','保存台账',r.id?'updateRoom':'newRoom',idx)
}
function readForm(x,i,reissue=false) {
  const read=x?.read||readings(s,month,null)
  const room=x?.id??'总表'
  const body=kinds.map(k=>{
    const v=read[k],result=meter(v,'0',k,!x)
    return `<section class="reading">${meterTitle(k)}${result.error?'<p class="orange">待确认 · '+esc(result.error)+'</p>':''}${pair(k,v,'',!owner && Boolean(v.prev))}
      <label class="tick"><input type="checkbox" name="${k}swap" ${v.swap?'checked':''}>本期换表</label>
      <div class="swap">${grid(field(k+'end','旧表止码',v.end),field(k+'start','新表起码',v.start))}</div>
      ${v.photo?'<img class="preview" src="'+esc(v.photo)+'" alt="留底照片">':''}
      <label class="upload">${icon('photo')}${v.photo?'更新':'拍照或选择'}${label[k]}表照片<input type="file" accept="image/*" name="${k}photo"></label>
      ${x&&owner?'<label class="tick"><input type="checkbox" name="'+k+'ok" '+(v.ok?'checked':'')+'>已核实'+label[k]+'表高用量</label>':''}</section>`
  }).join('')
  const rates=ratesAt(s,month)
  modal(room+(x?' 房':'')+(reissue?' · 改账':' · 抄表'),(reissue?`<p>按当前台账和单价（水 ${esc(rates.w)}、电 ${esc(rates.e)}）重算。旧版留档，原收款保留。</p>`:'')+body+
    (owner&&x?'<label class="tick"><input type="checkbox" name="skip" '+(read.skip?'checked':'')+'>本月只收水电（租金另付）</label>':'')+
    '<p>读数可留空，待补齐后才能出账。照片只留底。</p>',reissue?'确认作废旧版并重出':owner?'保存读数':'提交读数',reissue?'reissue':'saveRead',i)
}
function detail(x,i){
  const {bill,calc,id,read}=x
  const b=bill||{room:x.room,read,rates:x.rates,version:1}
  const older=s.bills.filter(y=>y.void && y.month===month && y.room.id===id)
  modal(id+' · '+month+(bill?' 账单':' 预览'),`<div class="receipt">${billLines(b,calc).map(([t,size])=>size>=42?'<h3>'+esc(t)+'</h3>':'<small>'+esc(t)+'</small>').join('')}</div>
    <div class="stack">${bill?action('image',icon('image')+'生成账单图片',i,'primary')+action('revise','作废重出',i):action('read','编辑读数 / 仅收水电',i)}</div>
    ${kinds.map(k=>read[k].photo?'<img class="preview" src="'+esc(read[k].photo)+'" alt="抄表留底">':'').join('')}
    ${older.map(y=>'<details><summary>已作废 · 第 '+y.version+' 版 · '+at(y.void)+'</summary>'+billLines(y,calculate(y)).map(([t])=>'<p>'+esc(t)+'</p>').join('')+'</details>').join('')}`,bill?'':'确认出账','issue',i)
}
function paymentHistory(x){
  return x.payments.filter(p=>owner||p.actor==='楼管').map(p=>'<p>'+esc(paymentText(p)+' · '+p.status+' · '+p.actor)+'<br>'+at(p.time)+'</p>').join('')||'<p>暂无经手记录</p>'
}
function collect(x,i) {
  const options=list.map((r,j)=>r.left>r.pending?`<option value="${j}">${esc(r.id)} · 可收 ${moneyText(r.left-r.pending)}</option>`:'').join('')
  const part=x?`<h3>应收 ${moneyText(x.calc.total)} · 尚欠 ${moneyText(x.left)}</h3><p>待确认 ${moneyText(x.pending)}，可部分收款。</p>`+field('amount','本次收款（元）',money(x.left-x.pending)):
    `<p>选择房间并填写各自分摊金额，一起记为一笔。</p><div id="parts"><section class="part"><label>收款房间<select name="room">${options}</select></label>${field('amount','分摊金额（元）')}</section></div>${btn('part',icon('plus')+'增加一间','flat')}<strong id="combined"></strong>`
  modal((x?x.id+' · ':'')+(owner?'登记已收':'登记代收'),part+'<label>收款方式<select name="method"><option>微信</option><option>现金</option><option>支付宝</option><option>银行转账</option><option>其他</option></select></label>'+(x?paymentHistory(x):''),owner?'确认已收':'提交给房东确认','pay',i)
}
function showImages(name,pages){
  modal(name,'<p>长按图片保存或转发。'+(name==='汇总图'?'仅供家人查账，请勿发给租客。':'请核对房号，仅发给该户。')+'</p>'+pages.map((url,i)=>`<img class="preview" alt="${name}" src="${url}"><a href="${url}" download="${month}-${name}-${i+1}.png">${icon('download')}保存图片 ${i+1}/${pages.length}</a>`).join(''))
}
function family() {
  const lines=list.filter(x=>x.left || !x.bill).map(x=>[x.id+' '+x.room.name+(x.bill?'　欠 ¥'+money(x.left):'　未出账')])
  const pages=[],pageCount=Math.max(1,Math.ceil(lines.length/18))
  do {
    pages.push(picture(month+' 家庭收租汇总 · '+(pages.length+1)+'/'+pageCount,[
      ['已收 ¥'+money(stats.paid),58,'#106358'],['应收 ¥'+money(stats.due),42],['还差 ¥'+money(stats.left),44,'#a54e14'],
      ['已出账 '+stats.issued+' / '+list.length+' 户 · 未出账不计入应收',32],['尚未收齐的房间',42],...(lines.length?lines.splice(0,18):[[list.length?'已全部收齐':'本月暂无在租房间']])]))
  } while(lines.length)
  showImages('汇总图',pages)
}
function report() {
  const matrix=[['账期','房号','租客称呼','状态','租金','水量','水费','电量','电费','应收','实收','欠款','待确认代收','截止日']]
  for(const x of list){
    const c=x.calc
    matrix.push([month,x.id,x.room.name,x.status,...(x.bill?[money(c.rent),qty(c.w.use),money(c.w.fee),qty(c.e.use),money(c.e.fee),money(c.total),money(x.paid),money(x.left),money(x.pending),c.due]:[])])
  }
  matrix.push([month,'合计','','','','','','','',money(stats.due),money(stats.paid),money(stats.left)],[],['表','总表用量','分表合计','差额'])
  for(const {k,main,diff} of stats.meters)matrix.push([label[k],main.error?'待定':qty(main.use),diff?qty(diff.sub):'待定',diff?qty(diff.delta):'待定'])
  download(month+'-月报.csv',csv(matrix))
}
async function commit(cmd,message,next,replace) {
  const draft=replace??structuredClone(s)
  if(replace)log(draft,actor(),next||month,message)
  else apply(draft,actor(),month,cmd)
  const revision=await save(draft,rev)
  rev=revision;s=draft
  if(next)month=next
  if(!s.manager)owner=true
  panel.close()
  render(Boolean(replace))
  notify(message)
}
async function submit(type,i,data){
  const x=i===''?null:current(i)
  const values=Object.fromEntries(data)
  if(type==='newRoom'||type==='updateRoom'||type==='importCSV'){
    const items=type==='importCSV'?roomsFrom(await values.file.text()):[Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v.trim()]))]
    return commit({type:'台账',items,edit:type==='updateRoom'},'已保存 '+items.length+' 间房的台账')
  }
  if(type==='saveRates')return commit({type:'单价',...values},'单价已保存，已出账单不变')
  if(type==='saveRead'||type==='reissue'){
    const read={skip:data.has('skip')},errors=[]
    for(const k of kinds){
      const file=data.get(k+'photo')
      const v=read[k]={swap:data.has(k+'swap'),ok:data.has(k+'ok')}
      for(const key of ['prev','now','end','start'])v[key]=values[k+key]?.trim()||''
      v.photo=file.size?await photo(file):(x?.read||readings(s,month,null))[k].photo
      const result=meter(v,'0',k,!x)
      if(result.error)errors.push(result.error)
    }
    return commit({type:type==='reissue'?'重出':'抄表',id:x?.id??null,read},type==='reissue'?'已作废旧版并重出':errors.length?'已保存，待确认 · '+errors.join('，'):'读数已保存')
  }
  if(type==='issue'||type==='batch')return commit({type:'出账',id:x?.id},'已出账，可查看并保存图片')
  if(type==='pay') {
    const rooms=x?[i]:data.getAll('room')
    const parts=data.getAll('amount').map((a,j)=>({id:current(rooms[j]).id,amount:money(cents(a))}))
    return commit({type:'收款',parts,method:values.method},owner?'已登记收款 '+moneyText(sum(parts.map(t=>cents(t.amount)))):'代收已登记，待房东确认')
  }
  if(type==='accept'||type==='reject')return commit({type:type==='accept'?'确认':'驳回',no:Number(i)},type==='accept'?'已确认到账':'已驳回，未计入实收')
  if(type==='clear'||type==='sample')return commit(null,type==='clear'?'已清空，现可添加房间':'已载入示例数据',type==='clear'?month:'2026-12',type==='clear'?blank():sample())
  if(type==='recover'){
    let restored
    try{restored=validate(JSON.parse(await values.file.text()))}catch{throw Error('备份格式或账目校验失败，原账本未改动')}
    return commit(null,'已从备份恢复',restored.log.at(-1)?.month||month,restored)
  }
}
async function handle(el){
  const {action:a,i}=el.dataset,x=current(i)
  if(a==='close')return panel.close()
  if(a==='role'){owner=!owner;page=owner?'bills':'meter';return render(true)}
  if(a==='page'){page=el.dataset.tab;return render(true)}
  if(a==='prev'||a==='next')return changeMonth(shift(month,a==='prev'?-1:1))
  if(a==='filter'){filter=el.textContent;render();return}
  if(a==='read'||a==='master'||a==='revise')return readForm(x,i,a==='revise')
  if(a==='collect')return collect(x,i)
  if(a==='payments')return modal(x.id+' · 收款记录',paymentHistory(x))
  if(a==='viewRead')return modal(x.id+' · 读数',kinds.map(k=>'<p>'+label[k]+'表 '+esc(x.read[k].prev)+' → '+esc(x.read[k].now)+'</p>').join(''))
  check(owner,'仅供房东操作')
  if(a==='settings')return settings()
  if(a==='history')return modal('操作记录 · '+month,s.log.filter(y=>y.month===month).reverse().map(y=>'<article><small>'+esc(y.actor)+' · '+at(y.time)+'</small>'+esc(y.text)+'</article>').join('')||'当月还没有操作')
  if(a==='toggle')return commit({type:'楼管'},s.manager?'已关闭楼管入口':'已开启楼管入口')
  if(a==='backup')return download(month+'-巷里备份.json',JSON.stringify(s),'application/json')
  if(a==='sample'||a==='clear')return modal(el.textContent,'<p>将替换当前所有月份、照片和操作记录。请先导出备份。</p>'+btn('backup','先导出备份'),'确认'+el.textContent,a)
  if(a==='restore'||a==='import'){
    const restore=a==='restore'
    return modal(el.textContent,'<p>'+(restore?'将覆盖全部月份，只选择自己导出的 JSON 备份。':'按模板列顺序使用 UTF-8 CSV。遇到重复房号将整批取消。')+'</p><label>选择文件<input type="file" name="file" required accept="'+(restore?'.json':'.csv')+'"></label>',restore?'确认覆盖并恢复':'导入台账',restore?'recover':'importCSV')
  }
  if(a==='rates')return modal('水电单价',prices(ratesAt(s,month))+'<p>自 '+month+' 起用于未出账房间，直到下一次设价。</p>','保存单价','saveRates')
  if(a==='allRooms'){
    const ids=[...new Set(s.rooms.map(r=>r.id))].filter(id=>latest(s.rooms,month,id))
    return modal('截至本月的台账',ids.map(id=>btn('term',esc(id)+' · '+esc(latest(s.rooms,month,id).name),'','data-id="'+esc(id)+'"')).join('')||'暂无房间')
  }
  if(a==='term')return editRoom(latest(s.rooms,month,el.dataset.id))
  if(a==='edit'||a==='add')return editRoom(x?latest(s.rooms,month,x.id):undefined,i)
  if(a==='detail')return detail(x,i)
  if(a==='issueAll')return modal('批量出账','<p>将按当前单价生成下列房间的账单，跳过已出账和待确认房间。</p><p>'+esc(list.filter(ready).map(y=>y.id).join('、'))+'</p>','确认出账 '+list.filter(ready).length+' 户','batch')
  if(a==='image')return showImages('账单',[picture(month+' 房租账单',billLines(x.bill,x.calc))])
  if(a==='multi')return collect()
  if(a==='part'){
    const copy=$('.part').cloneNode(true)
    copy.querySelector('input').value=''
    const used=[...panel.querySelectorAll('select[name="room"]')].map(y=>y.value)
    const opt=[...copy.querySelector('select').options].find(o=>!used.includes(o.value))
    check(opt,'没有更多可收款的房间')
    copy.querySelector('select').value=opt.value
    copy.insertAdjacentHTML('beforeend',btn('remove','移除','flat'))
    $('#parts').append(copy);return
  }
  if(a==='remove'){el.closest('.part').remove();return combined()}
  if(a==='accept'||a==='reject')return modal(el.textContent,'<p>'+esc(paymentText(s.payments[Number(i)-1]))+'</p><p>'+(a==='accept'?'核实收到该笔款项后入账。':'将保留记录，释放该房间的待确认金额。')+'</p>',el.textContent,a,i)
  if(a==='export')return report()
  if(a==='family')return family()
}
function changeMonth(m){validMonth(m);month=m;render(true)}
function combined(){
  if(!$('#combined'))return
  try{$('#combined').textContent='合计 '+moneyText(sum([...panel.querySelectorAll('[name=amount]')].map(n=>cents(n.value||0))))}
  catch{$('#combined').textContent='请核对金额'}
}
async function run(fn,writing=false){
  if(busy)return
  busy=true
  const active=panel.open?panel:app
  try{
    if(writing){
      active.inert=true
      notify('正在处理，请稍候…',false,true)
      await new Promise(resolve=>setTimeout(resolve,60))
    }
    await fn()
  }catch(error){notify(error.message||'操作失败，请核对后重试',true)}
  finally{busy=false;active.inert=false}
}
document.addEventListener('click',event=>{
  const el=event.target.closest('button[data-action],.row')
  if(el&&!el.classList.contains('selected'))run(()=>handle(el),el.dataset.action==='toggle')
})
panel.addEventListener('cancel',e=>{if(busy)e.preventDefault()})
panel.addEventListener('submit',e=>{
  e.preventDefault()
  const form=e.target,data=new FormData(form)
  if(form.dataset.action)run(()=>submit(form.dataset.action,form.dataset.i,data),true)
})
document.addEventListener('input',e=>{
  if(e.target.type==='search'){query=e.target.value;showRows()}
  if(e.target.name==='amount')combined()
  if(/^[we](prev|now|swap|start|end)$/.test(e.target.name)){
    const confirmed=panel.querySelector('[name='+e.target.name[0]+'ok]')
    if(confirmed)confirmed.checked=false
  }
})
document.addEventListener('change',e=>{
  if(e.target.name==='month')run(()=>changeMonth(e.target.value))
  if(e.target.name.endsWith('photo')&&e.target.files.length) {
    e.target.closest('label').childNodes[1].textContent='已选照片 · 点击可重选'
    notify('已选择照片，请保存读数')
  }
})
try {
  const saved=await load()
  s=saved?.data||sample()
  rev=saved?.rev??await save(s,0)
  const view=JSON.parse(localStorage.getItem('xiangli-view')||'{}')
  month=view.month||'2026-12';owner=!s.manager||view.owner!==false;page=view.page||'bills'
  render()
} catch(e) {
  app.innerHTML='<main>无法打开本地账本，请允许浏览器存储后刷新。'+esc(e.message)+'</main>'
}
