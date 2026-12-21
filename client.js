'use strict'
const $ = s=>document.querySelector(s)
function add(parent,tag,text=''){
  const el=document.createElement(tag)
  el.textContent=text
  parent.append(el)
  return el
}
const form=$('form')
const fields=project.fields.map(([label,choices],i)=>{
  const wrap=add(form,'label',label)
  const input=add(wrap,choices?'select':'input')
  if(choices)for(const choice of choices)add(input,'option',choice)
  input.value=project.example[i]
  input.required=true
  input.maxLength=60
  return input
})
const submit=add(form,'button',project.action)
const preview=location.protocol==='file:' || location.hostname.endsWith('.github.io')
let current
function render(state){
  if(current && state.revision<current.revision)return
  current=state
  submit.disabled=false
  $('#revision').textContent='REV '+state.revision
  const metrics=$('.metrics')
  metrics.replaceChildren()
  for(const [label,value] of project.metrics(state.rows)){
    const card=add(metrics,'div')
    add(card,'small',label.toUpperCase())
    add(card,'strong',value)
  }
  const table=$('table')
  table.replaceChildren()
  const header=add(add(table,'thead'),'tr')
  project.columns.forEach(c=>add(header,'th',c))
  const body=add(table,'tbody')
  for(const row of state.rows){
    const tr=add(body,'tr')
    row.forEach((value,i)=>add(tr,'td',i===1 && row[3]==='Open' && value!=='Pending'?'Voted':value))
  }
  const feed=$('#feed')
  feed.replaceChildren()
  if(!state.history.length)feed.textContent='Sample records loaded. Submit a change to begin.'
  const list=add(feed,'ol')
  for(const e of state.history)add(list,'li',new Date(e.at).toLocaleTimeString()+'   '+e.values.slice(0,2).join(' · '))
}
if(preview){
  $('#status').textContent='Preview · in memory only'
  render({revision:0,rows:project.seed,history:[]})
}else{
  submit.disabled=true
  const stream=new EventSource('/events')
  stream.onmessage=e=>{
    $('#status').textContent='● Live · local server'
    render(JSON.parse(e.data))
  }
  stream.onerror=()=>{$('#status').textContent='Reconnecting…';submit.disabled=true}
}
form.onsubmit=async e=>{
  e.preventDefault()
  const values=fields.map(f=>f.value.trim())
  $('output').textContent=''
  try{
    if(preview){
      render({revision:current.revision+1,rows:apply(current.rows,values),history:[{at:Date.now(),values},...current.history].slice(0,40)})
      return
    }
    submit.disabled=true
    const response=await fetch('/commands',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({id:crypto.randomUUID(),revision:current.revision,values})})
    const result=await response.json()
    if(!response.ok)throw Error(result.error)
    $('output').textContent='Saved revision '+result.revision
  }catch(err){
    $('output').textContent=err.message
    submit.disabled=false
  }
}
