const $=id=>document.getElementById(id)
const icon=(name,size=17)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const input=$('input'), dialog=document.querySelector('dialog')
for(const [id,name] of Object.entries({guide:'BookOpen',learn:'GraduationCap',play:'SquareTerminal',clear:'Trash2',expand:'Maximize2',closeGuide:'X',menu:'Menu',reset:'RotateCcw'})) $(id).insertAdjacentHTML('afterbegin',icon(name))
$('termTitle').innerHTML=icon('Terminal')+'Terminal'
$('keyTitle').innerHTML=icon('Database')+'Key explorer'
$('run').innerHTML+=' ↵'
let index,lab,last=0,cursor
const labs={}
try{Object.assign(labs,JSON.parse(localStorage.getItem('redis-lab-v1')||'{}'))}catch{}
function save(){
 try{localStorage.setItem('redis-lab-v1',JSON.stringify(labs,(k,v)=>v instanceof Map?{map:[...v]}:v instanceof Set?{set:[...v]}:v))}
 catch{$('termTitle').textContent='Storage unavailable'}
}
for(const item of Object.values(labs)){
 item.db=new Map(item.db.map)
 for(const row of item.db.values()){
   if(row.type==='hash'||row.type==='zset') row.value=new Map(row.value.map)
   if(row.type==='set') row.value=new Set(row.value.set)
 }
}
const tasks=i=>lessons[i]?.slice(3)||[]
const done=i=>labs[i]?.step===tasks(i).length
const expandedNotes=new Set()
function render(){
 const total=lessons.filter((_,i)=>done(i)).length
 $('progress').innerHTML=`<strong>Course progress</strong><span>${total} / ${lessons.length}</span><progress value="${total}" max="${lessons.length}"></progress>`
 $('course').innerHTML=lessons.map(([title],i)=>
   (groups[i]?'<h4>'+groups[i]+'</h4>':'')+`<button class="${index===i?'active':''}" data-id="${i}"><i class="${done(i)?'complete':''}">${done(i)?icon('Check',13):''}</i>${title}</button>`).join('')
 $('play').classList.toggle('selected',index<0)
 $('learn').classList.toggle('selected',index>=0)
 const panel=$('lesson')
 if(index<0){
 panel.innerHTML='<h5>Sandbox</h5><h1>Playground</h1><p>Try any supported command in this separate workspace. Select an example to load it in the terminal.</p><h3>Try a command</h3>'+['SET city Kochi','GET city','INCR visits','RPUSH queue task','LRANGE queue 0 -1','DBSIZE'].map(c=>`<button class="example" data-fill="${c}">${c}${icon('ArrowRight')}</button>`).join('')
 return
 }
 const [,title,intro]=lessons[index],list=tasks(index)
 const [question,explanation,examples,outcome]=notes[index]
 panel.innerHTML=`<h5>Lesson 0${index+1} <span>/</span> 09</h5><h1>${title}</h1>
 <img src="stack.svg" alt=""><p>${intro}</p>
 <details id="more" ${expandedNotes.has(index)?'open':''}>
 <summary>Learn more</summary>
 <b>${question}</b><p>${explanation}</p>
 <small>Optional · Select each command in order, then run it</small>
 ${examples.map(line=>`<button class="example" data-fill="${esc(line).replaceAll('"','&quot;')}">${esc(line)}${icon('ArrowRight',14)}</button>`).join('')}
 <p>${outcome}</p>
 </details>
 <h3>${icon('ListChecks',21)} Tasks <small>${lab.step} / ${list.length}</small></h3>
 ${list.map(([name,text,solution],i)=>`<article class="${lab.step===i?'current':lab.step>i?'finished':''}">
 <i>${lab.step>i?icon('Check',15):i+1}</i><div><b>${name}</b><p>${text}</p>
 <div class="hint" hidden>${commands[solution.split(' ')[0]][1]}<br>Click to load this example.
 <button class="example" data-fill="${solution}">${solution}${icon('ArrowRight',14)}</button></div></div>
 <button title="Show command hint" data-hint="${i}">${icon('Lightbulb')}</button></article>`).join('')}
 <footer><button id="previous" ${index?'':'disabled'}>${icon('ArrowLeft')} Previous</button>
 <button id="next" ${done(index)?'':'disabled'}>${index===lessons.length-1?'Install Redis':'Next lesson'}${icon('ArrowRight')}</button></footer>`
 $('more').ontoggle=e=>{
   if(e.target!==$('more'))return
   if(e.target.open)expandedNotes.add(index)
   else expandedNotes.delete(index)
 }
 $('previous').onclick=()=>openLab(index-1)
 $('next').onclick=index===lessons.length-1?showSetup:()=>openLab(index+1)
}
function keys(){
 expire(lab.db)
 $('count').textContent=lab.db.size
 const html=lab.db.size?[...lab.db].map(([key,{type,value,until}])=>{
 const data=typeof value==='string'?value:[...value]
 return `<div class="row"><b>${esc(key)||'""'}</b><small>${type}</small>${until?Math.ceil((until-Date.now())/1000)+'s':''}<code>${esc(JSON.stringify(data))}</code></div>`
 }).join(''):`<div class="empty">${icon('Box',32)}<b>No keys yet</b>Keys you create will appear here.</div>`
 if($('keys').innerHTML!==html)$('keys').innerHTML=html
}
function terminal(){
 $('output').innerHTML='<div class="welcome">Redis Lab <span>·</span> Local simulator<br>Type <em>HELP</em> for available commands.</div>'+lab.log.map(([line,response,error,note])=>`<div class="line"><em>redis &gt;</em> ${esc(line)}</div><div class="${error?'error':'reply'}">${esc(response)}</div>${note?'<div class="note">'+note+'</div>':''}`).join('')
 $('screen').scrollTop=$('screen').scrollHeight
 cursor=lab.history.length
}
function toggleSetup(show){
 $('setup').hidden=!show
 $('lesson').hidden=show
 $('tools').hidden=show
 $('install').classList.toggle('active',show)
 document.body.classList.remove('drawer')
}
function showSetup(){
 toggleSetup(true)
 $('course').querySelector('.active')?.classList.remove('active')
 $('play').classList.remove('selected')
 $('learn').classList.add('selected')
 window.scrollTo(0,0)
}
$('install').insertAdjacentHTML('afterbegin',icon('Database'))
$('install').onclick=showSetup
$('backLesson').onclick=()=>openLab(last)
$('sandbox').onclick=()=>openLab(-1)
function openLab(i){
 toggleSetup(false)
 index=i
 if(i>=0)last=i
 lab=labs[i]??={step:0,db:new Map(),log:[],history:[]}
 document.body.classList.remove('drawer')
 input.value=''
 render();keys();terminal()
 window.scrollTo(0,0)
}
function format(cmd,v){
 if(v==null)return '(nil)'
 if(Array.isArray(v))return v.map((s,i)=>i+1+') '+JSON.stringify(s)).join('\n')||'(empty array)'
 if(typeof v==='number')return '(integer) '+v
 return ['PING','SET','TYPE'].includes(cmd)?v:JSON.stringify(v)
}
document.querySelector('form').onsubmit=e=>{
 e.preventDefault()
 const line=input.value.trim()
 if(!line)return
 input.value=''
 if(/^help$/i.test(line))return $('guide').click()
 if(/^clear$/i.test(line))return $('clear').click()
 lab.history.push(line)
 let reply,error=false,note=''
 try{
 const args=parse(line),result=execute(lab.db,args)
 reply=format(args[0],result)
 const task=tasks(index)[lab.step]
 if(task && JSON.stringify(args)===JSON.stringify(parse(task[2]))){
 const expected=task[3]
 if(typeof expected==='function'?expected(result):task.length===3||JSON.stringify(result)===JSON.stringify(expected)){
 lab.step++
 note=done(index)?'✓ Lesson complete!':'✓ Task '+lab.step+' complete'
 render()
 }else note='Unexpected result. Check the key or repeat the earlier steps.'
 }else if(task){
   note='For task '+(lab.step+1)+', try '+task[2].split(' ')[0]+' or open the lightbulb hint.'
 }
 }catch(err){reply=err.message;error=true}
 lab.log.push([line,reply,error,note])
 lab.log=lab.log.slice(-80);lab.history=lab.history.slice(-100)
 keys();terminal();save();input.focus()
}
input.onkeydown=e=>{
 if(['ArrowUp','ArrowDown'].includes(e.key)){
 e.preventDefault()
 cursor=Math.min(lab.history.length,Math.max(0,cursor+(e.key==='ArrowUp'?-1:1)))
 input.value=lab.history[cursor]||''
 }
 if(e.key==='Tab'&&!e.shiftKey&&input.value){
 const matches=Object.keys(commands).filter(k=>k.startsWith(input.value.toUpperCase()))
 if(matches.length===1){e.preventDefault();input.value=matches[0]+' '}
 }
}
$('screen').onclick=()=>{if(!window.getSelection().toString())input.focus()}
$('clear').onclick=()=>{lab.log=[];terminal();save();input.focus()}
$('reset').onclick=()=>{
 if(confirm('Delete keys, history and task progress in this workspace?')){
 delete labs[index];openLab(index);save()
 }
}
function expand(){
 const full=$('terminal').classList.toggle('full')
 $('expand').innerHTML=icon(full?'Minimize2':'Maximize2')
 input.focus()
}
$('expand').onclick=expand
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!dialog.open){document.body.classList.remove('drawer');if($('terminal').classList.contains('full'))expand()}})
$('menu').onclick=()=>document.body.classList.toggle('drawer')
$('learn').onclick=()=>openLab(last)
$('play').onclick=()=>openLab(-1)
$('guide').onclick=()=>{$('search').value='';guide();dialog.showModal();$('search').focus()}
$('closeGuide').onclick=()=>dialog.close()
function guide(){
 $('results').innerHTML=Object.entries(commands).filter(([cmd,[syntax,text]])=>(cmd+' '+text).toLowerCase().includes($('search').value.toLowerCase())).map(([cmd,[syntax,text]])=>`<button data-fill="${cmd} "><code>${cmd} ${syntax}</code>${text}</button>`).join('')||'No commands found.'
}
$('search').oninput=guide
document.onclick=e=>{
 const btn=e.target.closest('button')
 if(!btn)return
 const {id,hint,fill}=btn.dataset
 if(id!=null)openLab(+id)
 if(hint!=null){
 const example=btn.parentElement.querySelector('.hint')
 example.hidden=!example.hidden
 btn.title=example.hidden?'Show command hint':'Hide hint'
 }
 if(fill){dialog.close();if(!$("setup").hidden)openLab(-1);input.value=fill;input.focus();input.scrollIntoView({block:'nearest'})}
}
openLab(Math.max(0,lessons.findIndex((_,i)=>!done(i))))
setInterval(keys,1000)
