// Money is always integer cents. Meter readings and rates use four decimal places.
export function check(ok, message = '数据格式不正确，请核对后重试') {
  if (!ok) throw Error(message)
}
export function checkPhoto(value) {
  check(!value || typeof value==='string' && /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(value),'照片格式无效，请重新选择')
}
export const kinds = ['w','e']
export const label = {w:'水', e:'电'}
export const unit = {w:'m³', e:'度'}
function scaled(value, precision) {
  const s = String(value).trim()
  check(/^\d{1,10}(\.\d+)?$/.test(s) && (s.split('.')[1] || '').length <= precision,
    '请填非负数字，整数最多 10 位，小数最多 '+precision+' 位')
  const [n,f=''] = s.split('.')
  return BigInt(n+f.padEnd(precision,'0'))
}
export const cents = x => scaled(x,2)
export const fixed = x => scaled(x,4)
const round = (n,d) => (n+d/2n)/d
function decimal(n,p) {
  const s = (n<0n?-n:n).toString().padStart(p+1,'0')
  return (n<0n?'-':'')+s.slice(0,-p)+'.'+s.slice(-p)
}
export const money = n => decimal(n,2)
export const qty = n => decimal(n,4).replace(/\.?0+$/,'')
export const sum = xs => xs.reduce((a,b)=>a+b,0n)
export function meter(m={},rate='0',k='w',master=false) {
  const names = {prev:'上期',now:'本期',end:'旧表止码',start:'新表起码'}
  const keys = ['prev','now',...(m.swap?['end','start']:[])]
  const missing = keys.filter(i => m[i]==null || !String(m[i]).trim())
  const price = fixed(rate)
  for (const i of keys) if (!missing.includes(i)) fixed(m[i])
  if (missing.length) return {error:label[k]+'表缺'+missing.map(i=>names[i]).join('、')+'读数'}
  const [a,b,end,start] = keys.map(i=>fixed(m[i]))
  if (m.swap ? end<a || b<start : b<a) return {error:label[k]+'表读数倒退，请核对或填换表'}
  const use = m.swap ? end-a+b-start : b-a
  const high = !master && use>fixed(k==='w'?50:1000)
  if (high && !m.ok) return {error:label[k]+'表用量偏高（'+qty(use)+unit[k]+'），请房东确认',high}
  return {use,fee:round(use*price,1000000n)}
}
export function difference(master,parts) {
  if (master.error || !parts.length || parts.some(x=>x.error)) return null
  const sub = sum(parts.map(x=>x.use))
  const delta = master.use-sub
  return {sub,delta,large:(delta<0n?-delta:delta)*10n>master.use}
}
export function shift(month,step) {
  const date = new Date(month+'-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth()+step)
  return date.toISOString().slice(0,7)
}
export function validMonth(month) {
  check(/^[12]\d{3}-(0[1-9]|1[0-2])$/.test(month),'请选择正确的账期')
}
export const days = month => new Date(Date.parse(shift(month,1)+'-01')-86400000).getUTCDate()
export function validRoom(r) {
  for (const s of [r.id,r.name]) check(typeof s==='string' && s.trim() && s.length<=60 && !/[\r\n]/.test(s),'请填房号和租客称呼，各限 60 字')
  cents(r.rent); cents(r.deposit)
  check(/^([1-9]|[12]\d|3[01])$/.test(r.day),'交租日请填 1 到 31')
  for (const d of [r.in,r.out]) if (d) {
    check(/^[12]\d{3}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d)) && new Date(d).toISOString().slice(0,10)===d,'请核对入住和退租日期')
  }
  check(!r.in || !r.out || r.out>=r.in,'退租不能早于入住')
}
export function calculate({month,room:r,read,rates}) {
  validMonth(month); validRoom(r)
  const length = days(month)
  const first = r.in?.startsWith(month) ? Number(r.in.slice(-2)) : 1
  const last = r.out?.startsWith(month) ? Number(r.out.slice(-2)) : length
  check(active(r,month),'当月不在租期内')
  const count = last-first+1
  const rent = read.skip?0n:round(cents(r.rent)*BigInt(count),BigInt(length))
  const note = read.skip?'仅收水电，本月不计租金':count===length?'整月租金':first+'–'+last+' 日，月租 '+r.rent+' × '+count+'/'+length+' 天'
  const [w,e] = kinds.map(k=>meter(read[k],rates[k],k))
  const errors = [w.error,e.error].filter(Boolean)
  const due = shift(month,1)
  return {rent,note,due:due+'-'+String(Math.min(Number(r.day),days(due))).padStart(2,'0'),w,e,errors,total:errors.length?null:rent+w.fee+e.fee}
}
const active = (r,m) => (!r.in || r.in.slice(0,7)<=m) && (!r.out || r.out.slice(0,7)>=m)
export const blank = () => ({schema:1,rooms:[],rates:[],reads:[],bills:[],payments:[],log:[],manager:false})
export const latest = (items,m,id) => items.filter(x=>x.month<=m && x.id===id).sort((a,b)=>a.month.localeCompare(b.month)).at(-1)
export const ratesAt = (s,m) => latest(s.rates,m) || {w:'',e:''}
export const findBill = (s,m,id) => s.bills.find(b=>b.month===m && b.room.id===id && !b.void)
export function readings(s,m,id) {
  const saved = s.reads.find(x=>x.month===m && x.id===id)
  if (saved) return saved
  const prior = s.reads.find(x=>x.month===shift(m,-1) && x.id===id)
  return {month:m,id,w:{prev:prior?.w.now||''},e:{prev:prior?.e.now||''}}
}
export function rows(s,m) {
  const ids = [...new Set(s.rooms.map(x=>x.id))]
  return ids.map(id=>{
    const bill = findBill(s,m,id)
    const room = bill?.room || latest(s.rooms,m,id)
    if (!room || !active(room,m)) return
    const read = bill?.read || readings(s,m,id)
    const rates = bill?.rates || ratesAt(s,m)
    const priced = rates.w!=='' && rates.e!==''
    const calc = calculate({month:m,room,read,rates:priced?rates:{w:'0',e:'0'}})
    const payments = s.payments.filter(p=>p.month===m && p.parts.some(t=>t.id===id))
    const amount = status => sum(payments.filter(p=>p.status===status).map(p=>cents(p.parts.find(t=>t.id===id).amount)))
    const paid = amount('已收'), pending = amount('待确认')
    const left = (bill?calc.total:0n)-paid
    return {id,room,read,rates,bill,calc,priced,paid,pending,left,payments,
      status:!bill?(calc.errors.length?'待确认':'待出账'):!left?'已收齐':paid?'部分收款':'未收'}
  }).filter(Boolean).sort((a,b)=>a.id.localeCompare(b.id,'zh',{numeric:true}))
}
export function totals(list,master) {
  const issued = list.filter(x=>x.bill)
  const paid = sum(issued.map(x=>x.paid)), due = sum(issued.map(x=>x.calc.total))
  const meters = kinds.map(k=>{
    const main = meter(master[k],'0',k,true)
    return {k,main,diff:difference(main,list.map(x=>x.calc[k]))}
  })
  return {due,paid,left:due-paid,issued:issued.length,meters}
}
export function log(s,actor,month,text,time=new Date().toISOString()) {
  s.log.push({actor,month,text,time})
}
// Apply a single command to a private draft. The caller commits only on success.
export function apply(s,actor,m,cmd,time=new Date().toISOString()) {
  validMonth(m)
  const owner = actor==='房东'
  const {type,id}=cmd
  check(owner || actor==='楼管' && s.manager && ['抄表','收款'].includes(type),'当前身份没有权限')
  const record = text=>log(s,actor,m,text,time)
  if (type==='楼管') {
    s.manager=!s.manager
    return record((s.manager?'开启':'关闭')+'楼管入口')
  }
  if (type==='台账') {
    check(cmd.items.length,'没有房间可导入')
    const ids = new Set()
    for (const item of cmd.items) {
      validRoom(item)
      check(!ids.has(item.id) && (cmd.edit || !s.rooms.some(r=>r.id===item.id)),'房号重复：'+item.id)
      ids.add(item.id)
      const start=item.in?.slice(0,7)
      const effective=!cmd.edit && start && start<m?start:m
      s.rooms.push({...item,month:effective})
      record(item.id+' 台账 · '+item.name+' 月租 '+item.rent+' 押金 '+item.deposit+' 交租日 '+item.day+' '+(item.in||'')+' 至 '+(item.out||''))
    }
    return
  }
  if (type==='单价') {
    fixed(cmd.w); fixed(cmd.e)
    s.rates.push({month:m,w:cmd.w,e:cmd.e})
    return record('设置水价 '+cmd.w+'，电价 '+cmd.e)
  }
  const list = rows(s,m)
  const get = key=>list.find(x=>x.id===key)
  const row = get(id)
  if (type==='抄表' || type==='重出') {
    check(id===null?owner && type==='抄表':row && Boolean(row.bill)===(type==='重出'),'请核对房号和出账状态')
    const read = {...cmd.read,month:m,id,actor,time}
    if (!owner) {
      read.skip=row.read.skip
      for (const k of kinds) {
        const base=row.read[k].prev
        if (base!=null && base!=='') check(read[k].prev===base,'上期读数已锁定，请联系房东修正')
        read[k].ok=false
      }
    }
    const details = kinds.map(k=>{
      const v=read[k]
      checkPhoto(v.photo)
      meter(v,'0',k,id===null)
      return label[k]+(v.prev||'空')+'→'+(v.now||'空')+(v.swap?' 换表 '+v.end+'/'+v.start:'')+(v.ok?' 已确认高用量':'')+(v.photo?' 附照片':'')
    })
    if (type==='重出') {
      const room=latest(s.rooms,m,id)
      const next={month:m,room,read,rates:ratesAt(s,m),time,version:row.bill.version+1}
      const c=calculate(next)
      check(!c.errors.length,c.errors.join('，'))
      check(c.total>=row.paid+row.pending,'新金额低于已收或待确认款，请先核对')
      row.bill.void=time
      s.bills.push(next)
      record(id+' 作废第 '+row.bill.version+' 版，重出第 '+next.version+' 版 ¥'+money(c.total))
    }
    s.reads=s.reads.filter(x=>x.month!==m || x.id!==id)
    s.reads.push(read)
    return record((id??'总表')+' 抄表 · '+details.join('，')+(read.skip?' 仅水电':''))
  }
  if (type==='出账') {
    const selected = id?[row]:list.filter(x=>!x.bill && x.priced && !x.calc.errors.length)
    check(selected.length,'暂无可出账房间，请补读数或设置单价')
    for (const x of selected) {
      check(x && !x.bill && x.priced && !x.calc.errors.length,'请先核对读数、单价或出账状态')
      s.bills.push({month:m,room:x.room,read:x.read,rates:x.rates,time,version:1})
      record(x.id+' 出账 ¥'+money(x.calc.total))
    }
    return
  }
  if (type==='收款') {
    const {parts,method}=cmd
    check(parts.length && (owner || parts.length===1) && new Set(parts.map(x=>x.id)).size===parts.length,'请核对收款房间，不能重复')
    check(['微信','现金','支付宝','银行转账','其他'].includes(method),'请选择收款方式')
    for (const t of parts) {
      const x=get(t.id)
      check(x?.bill && cents(t.amount)>0n && cents(t.amount)<=x.left-x.pending,'金额须大于 0 且不能超过未收余额（已扣除待确认款）')
    }
    const p={month:m,parts,method,time,actor,status:owner?'已收':'待确认',no:s.payments.length+1}
    s.payments.push(p)
    return record(paymentText(p)+' '+p.status)
  }
  check(['确认','驳回'].includes(type))
  const p=s.payments.find(x=>x.month===m && x.no===cmd.no)
  check(p?.status==='待确认','该笔已处理，请刷新')
  p.status=type==='确认'?'已收':'已驳回'
  p.reviewed=time
  record(type+'楼管代收 · '+paymentText(p))
}
export const paymentText = p=>'第 '+p.no+' 笔 '+p.method+' '+p.parts.map(t=>t.id+' ¥'+t.amount).join('、')
