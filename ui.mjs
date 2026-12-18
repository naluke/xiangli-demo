import {qty,money,unit,label,kinds,check} from './core.mjs'
const paths={
  logo:'M3 21V8l9-5 9 5v13H3M8 21V10h8v11M8 14h8M12 14v7',
  rooms:'M4 21V4h12v17M16 9h5v12H2M8 8h4M8 12h4M8 16h4',
  meter:'M3 15a9 9 0 1 1 18 0l-2 4H5zM12 15l5-6M7 12h.01M10 9h.01',
  bills:'M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6M9 12h6',
  pay:'M21 8H5a2 2 0 0 1 0-4h13v4M3 6v12a2 2 0 0 0 2 2h16V8M21 12h-6v4h6M17 14h.01',
  summary:'M3 3v18h18M8 16v-5M13 16V6M18 16V9',
  more:'M4 6h7m4 0h5M4 12h2m4 0h10M4 18h9m4 0h3M11 4v4M6 10v4M13 16v4',
  prev:'M15 6l-6 6 6 6',next:'M9 6l6 6-6 6',close:'M6 6l12 12M6 18L18 6',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  plus:'M5 12h14M12 5v14',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  water:'M12 2C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-13zM9 15q0 2 2 3',
  power:'M14 2 4 14h7l-1 8 10-13h-7z',check:'m4 12 5 5L20 6',
  photo:'M3 7h5l2-3h4l2 3h5v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  door:'M5 21V4l12-1v18M17 6h3v15H3M13 12v1',
  arrow:'M4 12h16m-6-6 6 6-6 6',image:'M3 4h18v16H3zM3 17l5-5 4 4 4-5 5 6M9 9h.01'
}
export const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
export const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const btn=(action,text,cls='',attr='')=>`<button type="button" data-action="${action}" class="${cls}" ${attr}>${text}</button>`
export const field=(name,title,value='',extra='inputmode="decimal"')=>`<label>${title}<input name="${name}" value="${esc(value)}" ${extra}></label>`
export const brand='<div class="brand"><i>'+icon('logo')+'</i>巷里收租</div>'
export const grid=(...items)=>'<div class="grid">'+items.join('')+'</div>'
export const prices=r=>grid(field('w','水价（元/m³）',r.w),field('e','电价（元/度）',r.e))
export const meterTitle=k=>`<strong class="${k}">${icon(k==='w'?'water':'power')}${label[k]}表 · ${unit[k]}</strong>`
export const pair=(k,m={},prefix='',lock=false)=>grid(field(prefix+k+'prev',lock?'上期（已锁定）':'上期读数',m.prev,lock?'readonly':undefined),field(prefix+k+'now','本期读数',m.now))
export const hero=(title,stats,action='')=>`<section class="hero"><div class="line"><div><small>${title}</small><div class="stats">${stats.map(([name,num])=>'<div><b>'+num+'</b><small>'+name+'</small></div>').join('')}</div></div>${action}</div></section>`
export const reportMeters=meters=>`<div class="grid meters">${meters.map(({k,main,diff})=>`<section class="box">${meterTitle(k)}<p>总表 ${main.error?'待补':qty(main.use)}　分表 ${diff?qty(diff.sub):'待定'}</p><b>差额 ${diff?qty(diff.delta)+' '+unit[k]:'待定'}</b> ${diff?.large?'<span class="warn tag">差额较大</span>':''}<small>${main.error||(!diff?'请补齐并核对各户读数':'')}</small></section>`).join('')}</div>`
export const moneyText=x=>'¥'+money(x).replace(/\B(?=(\d{3})+\.)/g,',')
export const pill=(s,tone='')=>`<span class="tag ${tone}">${esc(s)}</span>`
let timer
export function notify(msg,error=false,wait=false) {
  const toast=document.querySelector('#toast')
  const target=document.querySelector('dialog[open]')||document.body
  target.append(toast)
  clearTimeout(timer)
  toast.textContent=msg
  toast.className=error?'error':''
  if(!wait)timer=setTimeout(()=>toast.textContent='',error?5500:3000)
}
export function download(name,text,type='text/csv;charset=utf-8') {
  const url=URL.createObjectURL(new Blob([text],{type}))
  const link=document.createElement('a')
  link.href=url;link.download=name;link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
  notify('已生成文件，请查看浏览器下载')
}
export async function photo(file) {
  check(file.type.startsWith('image/') && file.size<=16000000,'请选择 16 MB 以内的照片')
  const url=URL.createObjectURL(file)
  try {
    const img=new Image()
    img.src=url
    await img.decode()
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,1280/Math.max(img.width,img.height))
    canvas.width=img.width*scale;canvas.height=img.height*scale
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
    return canvas.toDataURL('image/jpeg',.78)
  } finally {URL.revokeObjectURL(url)}
}
// Wrap before painting. Split long family lists into separate, readable pages.
export function picture(title,lines) {
  const c=document.createElement('canvas'),ctx=c.getContext('2d')
  c.width=900
  const wrapped=[]
  for(const [line,size=36,color='#193c37'] of lines) {
    const font=(size>=42?'bold ':'')+size+'px sans-serif'
    ctx.font=font
    let text=''
    for (const char of line) {
      if(ctx.measureText(text+char).width>784){wrapped.push({text,font,size,color});text=''}
      text+=char
    }
    wrapped.push({text,font,size,color})
  }
  c.height=220+wrapped.reduce((a,x)=>a+x.size+28,0)
  ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
  ctx.fillStyle='#106358';ctx.fillRect(0,0,c.width,140)
  ctx.fillStyle='white';ctx.font='bold 46px sans-serif';ctx.fillText(title,54,88)
  let y=166
  for(const x of wrapped) {
    ctx.font=x.font;ctx.fillStyle=x.color;y+=x.size+14
    ctx.fillText(x.text,54,y);y+=14
  }
  const url=c.toDataURL()
  check(url.length>50,'图片过长，请改用表格导出')
  return url
}
export function billLines(b,c) {
  const lines=[[b.room.id+' 房 · 第 '+b.version+' 版',45],['缴费截止 '+c.due],['租金 ¥'+money(c.rent),42],[c.note,32]]
  for(const k of kinds) {
    const v=b.read[k]
    lines.push([label[k]+'费 ¥'+money(c[k].fee),42],['上期 '+v.prev+' → 本期 '+v.now])
    if(v.swap)lines.push(['换表 · 旧表止码 '+v.end+' / 新表起码 '+v.start,32])
    lines.push(['用量 '+qty(c[k].use)+' '+unit[k]+' × 单价 ¥'+b.rates[k]+'/'+unit[k],32])
  }
  return [...lines,['合计 ¥'+money(c.total),56,'#106358']]
}
