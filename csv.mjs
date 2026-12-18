import {check} from './core.mjs'
export function csv(matrix) {
  return '\ufeff'+matrix.map(row=>row.map(v=>{
    let s=String(v??'')
    if (/^\s*[=+@-]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) s="'"+s
    return '"'+s.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
}
export function parse(text) {
  return text.replace(/^\ufeff/,'').split(/\r?\n/).filter(l=>l.trim()).map(line=>{
    const result=[]
    let field='',quoted=false
    for (let i=0;i<line.length;i++) {
      const c=line[i]
      if(c==='"' && quoted && line[i+1]==='"'){field+='"';i++}
      else if(c==='"') quoted=!quoted
      else if(!quoted && c===','){result.push(field.trim());field=''}
      else field+=c
    }
    check(!quoted,'CSV 引号不完整')
    return [...result,field.trim()]
  })
}
export function roomsFrom(text){
  const [header,...data]=parse(text)
  check(header && header.slice(0,5).join() === '房号,租金,押金,交租日,租客称呼','请使用台账模板的列顺序')
  return data.map(row=>{
    check(row.length>=5 && row.length<=7,'请检查 CSV 列数')
    const [id,rent,deposit,day,name,entry='',out='']=row
    return {id,rent,deposit,day,name,in:entry,out}
  })
}
