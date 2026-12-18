import {blank,apply,rows,money} from './core.mjs'
export function sample() {
  const s=blank()
  s.example=true
  for (const month of ['2026-11','2026-12']) {
    const dec=month==='2026-12'
    let t=0
    const doIt=(cmd,by='房东')=>apply(s,by,month,cmd,new Date(Date.parse(month+'-28T08:00:00+08:00')+60000*t++).toISOString())
    if (!dec) {
      doIt({type:'楼管'})
      doIt({type:'单价',w:'3.20',e:'0.68'})
      doIt({type:'台账',items:Array.from({length:30},(_,i)=>({
        id:String(101+100*Math.floor(i/6)+i%6),
        name:'陈林李黄王刘张吴杨许周赵郑曾何梁罗邓谢蔡余宋冯唐马彭叶朱苏沈'[i]+(i%2?'先生':'女士'),
        rent:String(980+i%6*50),deposit:'2000',day:'5',in:'',out:i===3?'2026-12-15':''
      }))})
    }
    if (dec) doIt({type:'台账',edit:true,items:[{...s.rooms[4],in:'2026-12-16',name:'程先生'}]})
    for (const [i,{id}] of rows(s,month).entries()) {
      const a=82+i*4+(dec?7:0), b=460+i*8+(dec?100:0)
      const read={w:{prev:String(a),now:String(a+5+i%5)},e:{prev:String(b),now:String(b+90+i%22)}}
      if (!dec) {read.w.now=String(a+7);read.e.now=String(b+100)}
      if (dec && id==='101') read.w.now='86'
      if (dec && id==='102') read.e={...read.e,swap:true,end:String(b+30),start:'2',now:'63'}
      if (dec && id==='103') read.e.now=''
      if (dec && id==='106') read.skip=true
      if (dec && id==='206') read.e.now=String(b+1300)
      doIt({type:'抄表',id,read},read.skip?'房东':'楼管')
    }
    doIt({type:'抄表',id:null,read:{w:{prev:dec?'1300':'1000',now:dec?'1680':'1300'},e:{prev:dec?'6000':'3000',now:dec?'12000':'6000'}}})
    const ready=rows(s,month).filter(x=>!x.calc.errors.length && (!dec || !['104','105','106'].includes(x.id)))
    for (const r of ready) doIt({type:'出账',id:r.id})
    const pay=(ids,amount,manager=false)=>doIt({type:'收款',method:manager?'现金':'微信',parts:ids.map(id=>({id,amount:amount||money(ready.find(x=>x.id===id).calc.total)}))},manager?'楼管':'房东')
    if (!dec) {for (const r of ready) pay([r.id]); continue}
    pay(['201'],'500.00')
    pay(['202','203'])
    pay(['204'],null,true)
    doIt({type:'确认',no:s.payments.length})
    pay(['205'],'600',true)
    doIt({type:'驳回',no:s.payments.length})
    pay(['301'],null,true)
    for (const r of ready) if (Number(r.id)>303 && r.id!=='502') pay([r.id])
  }
  return s
}
