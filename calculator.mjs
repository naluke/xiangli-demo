import {check,difference,fixed,kinds,label,meter,money,qty,sum} from './core.mjs'
import {brand,btn,download,esc,field,grid,icon,meterTitle,notify,pair,prices,reportMeters} from './ui.mjs'
import {csv} from './csv.mjs'
const $=q=>document.querySelector(q)
const key='xiangli-calculator'
let state,output,n=0
try{state=JSON.parse(localStorage.getItem(key))}catch{}
state??={rates:{},main:{},rooms:[{id:'101'},{id:'102'}]}
function fields(r,p) {
  return grid(...kinds.map(k=>'<div>'+meterTitle(k)+pair(k,r[k],p)+'</div>'))
}
function add(r) {
  const p='r'+(++n)
  $('#subs').insertAdjacentHTML('beforeend',`<section class="box sub" data-key="${p}"><div class="line">${field(p+'id','房号',r.id,'required maxlength="60"')}${btn('remove','移除','flat')}</div>${fields(r,p)}</section>`)
  for (const button of document.querySelectorAll('.sub button')) button.disabled=$('#subs').children.length===1
}
$('#app').innerHTML=`<header><div class="bar">${brand}<b>独立计算器</b></div></header>
  <main class="calc"><h1>水电费计算</h1><p>免登录 · 只用本页读数，不读取房间台账。草稿保存在此浏览器。</p>
  <form><section class="box"><h2>水电单价</h2>${prices(state.rates)}<h2>楼栋总表</h2>${fields(state.main,'m')}</section>
  <div class="line"><h2>各户分表</h2>${btn('add',icon('plus')+'添加一户','flat')}</div><div id="subs"></div>
  <div class="actions">${btn('add',icon('plus')+'添加一户')}<button type="submit" class="primary">计算水电费</button></div></form>
  <div id="result"></div></main>`
state.rooms.forEach(add)
function update(){
  const data=new FormData($('form'))
  const val=k=>data.get(k).trim()
  const read=p=>Object.fromEntries(kinds.map(k=>[k,{prev:val(p+k+'prev'),now:val(p+k+'now')}]))
  state={rates:{w:val('w'),e:val('e')},main:read('m'),rooms:[...document.querySelectorAll('.sub')].map(el=>({id:val(el.dataset.key+'id'),...read(el.dataset.key)}))}
  $('#result').innerHTML=''
  output=null
  try{localStorage.setItem(key,JSON.stringify(state))}
  catch{notify('无法保存草稿，请在关闭前导出计算结果',true)}
}
document.addEventListener('input',update)
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.action==='add'){add({});update();$('.sub:last-child input').focus()}
  if(b.dataset.action==='remove'){b.closest('.sub').remove();$('.sub button').disabled=$('#subs').children.length===1;update()}
  if(b.dataset.action==='export'&&output)download('水电分户表.csv',csv(output))
})
$('form').onsubmit=e=>{
  e.preventDefault()
  update()
  try{
    const {rates,main,rooms}=state
    check(rates.w&&rates.e,'请先填写水电单价')
    fixed(rates.w);fixed(rates.e)
    check(rooms.every(r=>r.id)&&new Set(rooms.map(r=>r.id)).size===rooms.length,'房号不能为空或重复')
    const compute=(r,k)=>{
      const x=meter(r[k],rates[k],k,true)
      check(!x.error,(r.id||'总表')+' · '+x.error)
      return x
    }
    const results=rooms.map(r=>({id:r.id,w:compute(r,'w'),e:compute(r,'e')}))
    const meters=kinds.map(k=>{
      const master=compute(main,k)
      return {k,main:master,diff:difference(master,results.map(r=>r[k]))}
    })
    output=[['房号','水量','水价','水费','电量','电价','电费','合计']]
    const html=results.map(r=>{
      const total=money(r.w.fee+r.e.fee)
      output.push([r.id,qty(r.w.use),rates.w,money(r.w.fee),qty(r.e.use),rates.e,money(r.e.fee),total])
      return '<article><b>'+esc(r.id)+' · ¥'+total+'</b><p>水 '+qty(r.w.use)+' m³ / ¥'+money(r.w.fee)+'　电 '+qty(r.e.use)+' 度 / ¥'+money(r.e.fee)+'</p></article>'
    }).join('')
    output.push([],['表','总表','分表','差额'],...meters.map(x=>[label[x.k],qty(x.main.use),qty(x.diff.sub),qty(x.diff.delta)]))
    $('#result').innerHTML='<h2>合计 ¥'+money(sum(results.map(r=>r.w.fee+r.e.fee)))+'</h2>'+reportMeters(meters)+'<section class="box">'+html+btn('export',icon('download')+'导出 CSV','primary')+'</section>'
    $('#result').scrollIntoView()
    notify('计算完成，可导出分户表')
  }catch(err){notify(err.message,true)}
}
