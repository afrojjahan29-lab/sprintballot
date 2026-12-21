'use strict'
const project = {
  "name": "SprintBallot",
  "id": "sprintballot",
  "port": 4317,
  "columns": [
    "Participant",
    "Estimate",
    "Round",
    "Phase"
  ],
  "seed": [
    [
      "Alex",
      "Pending",
      1,
      "Open"
    ],
    [
      "Rin",
      "Pending",
      1,
      "Open"
    ],
    [
      "Jo",
      "Pending",
      1,
      "Open"
    ]
  ],
  "fields": [
    [
      "Action",
      [
        "Vote",
        "Reveal",
        "Next"
      ]
    ],
    [
      "Participant",
      [
        "Alex",
        "Rin",
        "Jo"
      ]
    ],
    [
      "Points",
      [
        "1",
        "2",
        "3",
        "5",
        "8",
        "13"
      ]
    ]
  ],
  "example": [
    "Vote",
    "Alex",
    "5"
  ],
  "invalid": [
    "Reveal",
    "Alex",
    "5"
  ],
  "expected": [
    0,
    [
      "Alex",
      "5",
      1,
      "Open"
    ]
  ],
  "action": "Apply"
}
project.metrics = rows=>[['Round',rows[0][2]],['Votes',rows.filter(r=>r[1]!=='Pending').length],['Median',rows[0][3]==='Open'?'—':rows.map(r=>+r[1]).sort((a,b)=>a-b)[1]]]
function requireRule(condition,message){
  if(!condition)throw Error(message)
}
function integer(value,min=1,max=1000000){
  const n=Number(value)
  requireRule(/^\d+$/.test(value)&&Number.isSafeInteger(n)&&n>=min&&n<=max,'Enter an integer from '+min+' to '+max)
  return n
}
function find(rows,key){
  const row=rows.find(r=>r[0]===key)
  requireRule(row,'Unknown record. Use an ID shown above.')
  return row
}
const change = (rows,[op,id,points])=>{
 const open=rows[0][3]==='Open'
 if(op==='Vote'){
   requireRule(open,'Round closed')
   find(rows,id)[1]=points
 }else if(op==='Reveal'){
   requireRule(open&&rows.every(r=>r[1]!=='Pending'),'Wait for all voters')
   rows.forEach(r=>r[3]='Revealed')
 }else{
   requireRule(!open,'Reveal first')
   rows.forEach(r=>{r[1]='Pending';r[2]++;r[3]='Open'})
 }
}
function apply(original,values){
  requireRule(Array.isArray(values)&&values.length===project.fields.length,'Missing fields')
  project.fields.forEach(([,choices],i)=>{
    const value=values[i]
    requireRule(typeof value==='string'&&value.length<=60&&value.trim()===value&&value.length>0,'Expected 1–60 characters')
    if(choices)requireRule(choices.includes(value),'Invalid option')
  })
  const rows=structuredClone(original)
  change(rows,values)
  requireRule(rows.length<=100,'Record limit reached')
  requireRule(rows.flat().every(v=>typeof v!=='number'||Number.isSafeInteger(v)),'Numeric limit reached')
  return rows
}
if(typeof module!=='undefined')module.exports={project,apply}
