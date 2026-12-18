import {checkPhoto,check,validRoom,validMonth,calculate,rows,fixed,cents,meter,kinds} from './core.mjs'
let db
const connect = () => db ??= new Promise((resolve,reject)=>{
  const req=indexedDB.open('xiangli-demo',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('ledger')
  req.onsuccess=()=>resolve(req.result)
  req.onerror=()=>reject(req.error)
})
export async function load() {
  const conn=await connect()
  return new Promise((resolve,reject)=>{
    const req=conn.transaction('ledger').objectStore('ledger').get('current')
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}
export async function save(data,rev) {
  const conn=await connect()
  return new Promise((resolve,reject)=>{
    const tx=conn.transaction('ledger','readwrite')
    const store=tx.objectStore('ledger')
    const req=store.get('current')
    req.onsuccess=()=>{
      if ((req.result?.rev??0)!==rev) {
        reject(Error('另一页面更新了账本，请刷新后重试'))
        tx.abort()
      } else store.put({data,rev:rev+1},'current')
    }
    tx.oncomplete=()=>resolve(rev+1)
    tx.onabort=()=>reject(Error('未能保存，请检查浏览器剩余空间或存储权限'))
  })
}
export function validate(s) {
  check(s.schema===1 && typeof s.manager==='boolean')
  const months=new Set()
  for (const group of [s.rooms,s.rates,s.reads,s.bills,s.payments,s.log]) {
    check(Array.isArray(group))
    for (const x of group) {validMonth(x.month);months.add(x.month)}
  }
  const timestamp=t=>typeof t==='string' && Number.isFinite(Date.parse(t))
  const actor=a=>['楼管','房东'].includes(a)
  for(const event of s.log)check(timestamp(event.time) && actor(event.actor) && typeof event.text==='string')
  for (const r of s.rooms) validRoom(r)
  const byRoom=new Map(),versions=new Map()
  const key=(m,id)=>JSON.stringify([m,id])
  for (const read of s.reads) {
    const id=key(read.month,read.id)
    check(!byRoom.has(id) && timestamp(read.time) && actor(read.actor))
    check(read.id===null || s.rooms.some(r=>r.id===read.id && r.month<=read.month))
    byRoom.set(id,read)
  }
  for (const rate of s.rates) {check(rate.id===undefined);fixed(rate.w);fixed(rate.e)}
  for (const read of [...s.reads,...s.bills.map(b=>b.read)]) for(const k of kinds) {
    const m=read[k]
    check(m);checkPhoto(m.photo)
    meter(m,'0',k)
  }
  for (const b of s.bills) {
    const id=key(b.month,b.room.id)
    const old=versions.get(id)
    check(timestamp(b.time) && (!b.void || timestamp(b.void)))
    check(!calculate(b).errors.length && b.read.id===b.room.id && b.read.month===b.month)
    check(b.version===(old?.version||0)+1 && (!old || old.void===b.time))
    versions.set(id,b)
  }
  for(const [id,b] of versions) {
    check(!b.void && JSON.stringify(byRoom.get(id))===JSON.stringify(b.read))
  }
  for (const [i,p] of s.payments.entries()) {
    check(timestamp(p.time) && actor(p.actor) && ['现金','微信','支付宝','银行转账','其他'].includes(p.method))
    if (p.actor==='房东') check(p.status==='已收')
    else check(p.parts.length===1 && (p.status==='待确认'?!p.reviewed:timestamp(p.reviewed)))
    check(p.no===i+1 && ['待确认','已收','已驳回'].includes(p.status) && p.parts.length && new Set(p.parts.map(t=>t.id)).size===p.parts.length)
    for (const t of p.parts) check(cents(t.amount)>0n)
  }
  for (const m of months) {
    const list=rows(s,m)
    check(list.filter(x=>x.bill).length===s.bills.filter(b=>b.month===m&&!b.void).length)
    for (const x of list) check(x.left>=x.pending)
    for (const p of s.payments.filter(p=>p.month===m)) for (const t of p.parts) check(list.some(x=>x.bill && x.id===t.id))
  }
  return s
}
