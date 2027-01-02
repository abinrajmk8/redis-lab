// Each topic contains a concept, a prediction, two command prompts and a syntax check.
const topics=[
 ['Where does Redis primarily serve data from?','Memory','A CSV file','Browser cookies','Memory allows fast lookups by key.',
 'SET x red|SET x blue|GET x','"blue"','"red"','(nil)','SET replaces the previous value.',
 'Check connectivity','PING','Save the string hello world under msg','SET msg "hello world"','GET'],
 ['How does Redis treat colons in keys?','Ordinary characters','Folder separators','Wildcards','Colons organize names by convention.',
 'SET u:2 Ana|DEL u|EXISTS u:2','1','0','2','The two names identify different keys.',
 'Inspect the data type of item','TYPE item','Remove item','DEL item','EXISTS'],
 ['Why use INCR for concurrent visits?','One atomic update','It creates a list','It sets a timeout','Separate reads and writes risk a lost update.',
 'INCR n|INCRBY n 5|DECR n','5','6','4','A missing counter starts at zero.',
 'Add 8 to visits in one command','INCRBY visits 8','Subtract one from visits','DECR visits','INCR'],
 ['Which structure groups named fields?','Hash','List','String','A hash maps field names to values.',
 'HSET u age 12|HSET u age 13','0','1','13','HSET counts new fields, even when an existing value changes.',
 'Read city from hash u','HGET u city','Set city in u to Rome','HSET u city Rome','HGETALL'],
 ['Which pair makes a FIFO queue?','RPUSH and LPOP','LPUSH and LPOP','RPUSH and RPOP','Push and pop at opposite ends to remove the oldest item.',
 'LPUSH q a|LPUSH q b|RPOP q','"a"','"b"','2','The list holds b then a. The right end holds a.',
 'Append task to q','RPUSH q task','Read every item in q using indices 0 and -1','LRANGE q 0 -1','LPOP'],
 ['What does a set guarantee?','Unique members','Insertion order','Numeric scores','Sets deduplicate identical members.',
 'SADD s x|SADD s x','0','1','2','The second insertion adds no new member.',
 'Check whether s contains sam','SISMEMBER s sam','List all members of s','SMEMBERS s','SADD'],
 ['What determines sorted set order first?','Score','Insertion time','Member length','Scores order the members. Names break ties.',
 'ZADD z 9 Jo|ZADD z 4 Lu|ZADD z 3 Jo|ZRANGE z 0 0','["Jo"]','["Lu"]','["Jo","Lu"]','Jo now has the lowest score and the range stops at the first item.',
 'Assign Bo 8 points in z','ZADD z 8 Bo','Read the top scorer from z using reverse order','ZREVRANGE z 0 0','ZRANGE'],
 ['What does TTL return for a missing key?','-2','-1','0','-1 is reserved for a key without a timeout.',
 'SET a x|EXPIRE a 90|SET a y|TTL a','-1','-2','90','A plain SET clears any previous timeout.',
 'Remove the timeout on a','PERSIST a','Expire a after 30 seconds','EXPIRE a 30','TTL'],
 ['What should a cache miss usually trigger?','Read the source','Delete the source','Return stale data forever','Read the authoritative data and cache a fresh copy.',
 'SET cache warm|DEL cache|GET cache','(nil)','"warm"','0','Invalidation removes the cached value.',
 'Read cache:city','GET cache:city','Invalidate cache:city immediately using deletion','DEL cache:city','EXPIRE'],
 ['Which structure can replay past events?','Stream','Pub/Sub channel','Counter','Pub/Sub only delivers to active listeners.',
 'SUBSCRIBE news|UNSUBSCRIBE news|PUBLISH news hi','0','1','"hi"','There are no remaining subscribers.',
 'Listen on alerts','SUBSCRIBE alerts','Send hello to alerts','PUBLISH alerts hello','UNSUBSCRIBE'],
 ['What does EXEC guarantee?','No interleaving during execution','Rollback on any runtime error','Automatic key expiration','Other clients cannot interrupt the group.',
 'MULTI|SET key yes|DISCARD|GET key','(nil)','"yes"','QUEUED','DISCARD cancels pending writes.',
 'Start a transaction','MULTI','Commit queued commands','EXEC','DISCARD'],
 ['What does * mean in XADD?','Generate an ID','Delete all entries','Subscribe to everything','Redis assigns a monotonically increasing ID.',
 'XADD log * x y|XRANGE log - +|XLEN log','1','0','2','Reading does not consume an entry.',
 'Append field kind with value open to log using an automatic ID','XADD log * kind open','Read the full log stream','XRANGE log - +','XLEN'],
 ['What does pipelining reduce?','Network round trips','Stored keys','Command count','The client sends multiple commands before waiting for replies.',
 'PIPELINE|SET a red|GET a|SEND','["OK","red"]','["red","OK"]','(nil)','Replies arrive in request order.',
 'Start buffering with the lab control','PIPELINE','Flush the lab batch','SEND','GET']
]
function quizFor(i){
 const t=topics[i],cmd=t[14]
 const choice=(offset,kind)=>({kind,prompt:t[offset],answer:t[offset+1],choices:t.slice(offset+1,offset+4),why:t[offset+4]})
 const write=n=>({kind:'Write a command',prompt:t[n],answer:t[n+1],why:commands[t[n+1].split(' ')[0]][1]})
 return [choice(0,'Concept'),choice(5,'Predict the last reply'),write(10),write(12),
 {kind:'Command recall',prompt:commands[cmd][1]+' Which command fits?',answer:cmd,choices:[cmd,...Object.keys(commands).filter(k=>k!==cmd&&k[0]===cmd[0]).concat(['TYPE','DEL','PING']).filter((k,i,a)=>k!==cmd&&a.indexOf(k)===i).slice(0,2)],why:'Syntax · '+cmd+' '+commands[cmd][0]}]
 .map((q,j)=>({...q,id:i+'-'+j,topic:i}))
}
function correct(q,answer){
 if(q.choices)return answer===q.answer
 try{return JSON.stringify(parse(answer))===JSON.stringify(parse(q.answer))}catch{return false}
}
// Allow inspection commands between steps without breaking an exercise.
function inOrder(history,sequence){
 const steps=sequence.split('|')
 let next=0
 for(const command of history)if(command===steps[next])next++
 return next===steps.length
}
const exercises=[
 ['Unique visitors','Track exactly two distinct users, `Jo` and `Lee`, in `visitors`. Record `Jo` twice without duplicating the member.',
 [['Both names in one set',d=>d.get('visitors')?.type==='set'&&d.get('visitors').value.size===2&&['Jo','Lee'].every(n=>d.get('visitors').value.has(n)),'Key explorer shows the set `visitors` with `Jo` and `Lee`.'],['Two attempts to add Jo',(_,h)=>h.filter(x=>x==='SADD visitors Jo').length>=2,'Adding `Jo` again returns `0`. The set still has one `Jo`.']]],
 ['Reverse the queue','The list `line` holds `A`, `B`, `C` in that order. Remove the newest item from the right.',
 [['C removed from the right',(_,h)=>h.includes('RPOP line'),'The terminal returns `C`.'],['Only A then B remain',d=>JSON.stringify(d.get('line')?.value)==='["A","B"]','Key explorer shows `line` with `A` followed by `B`.']],['RPUSH line A','RPUSH line B','RPUSH line C']],
 ['Publish atomically','Use a transaction to set `status` to `live` and increment `releases` once.',
 [['Both writes committed together',(_,h)=>inOrder(h,'MULTI|SET status live|INCR releases|EXEC')||inOrder(h,'MULTI|INCR releases|SET status live|EXEC'),'The transaction returns `OK` for the write and `1` for the increment.'],['One live release',d=>d.get('status')?.value==='live'&&d.get('releases')?.value==='1','Key explorer shows `status` = `live` and `releases` = `1`.']]],
 ['Shopping cart','Store quantities in hash `cart:7`. Use fields `pen` and `book`. Add `1` pen and `2` books, then update the pen quantity to `3`.',
 [['One pen added',(_,h)=>h.includes('HSET cart:7 pen 1'),'Key explorer initially shows `pen` = `1` in `cart:7`.'],['Two books and three pens',d=>d.get('cart:7')?.value.get?.('book')==='2'&&d.get('cart:7').value.get('pen')==='3','Key explorer shows `cart:7` with `book` = `2` and `pen` = `3`.']]],
 ['Leaderboard','Give `Ana` `18` and `Mo` `25` points in `scores`. Retrieve just the winner in descending order.',
 [['Both scores recorded',d=>d.get('scores')?.value.get?.('Ana')===18&&d.get('scores').value.get('Mo')===25,'Key explorer shows `scores` with `Ana` = `18` and `Mo` = `25`.'],['Winner read',(_,h)=>inOrder(h,'ZADD scores 25 Mo|ZREVRANGE scores 0 0')&&inOrder(h,'ZADD scores 18 Ana|ZREVRANGE scores 0 0'),'The terminal returns only `Mo`.']]],
 ['API rate limiter','Model a fixed window. Increment `calls` once, give it `60` seconds, then increment twice more. At `3` requests your application would reject a fourth. This exercise models one client.',
 [['Timer set after first request',(_,h)=>inOrder(h,'INCR calls|EXPIRE calls 60|INCR calls|INCR calls'),'The first increment returns `1`, setting the timeout returns `1`, and the next increments return `2` and `3`.'],['Three calls with an active timeout',d=>d.get('calls')?.value==='3'&&d.get('calls').until>Date.now(),'Key explorer shows `calls` = `3` with time remaining.']]],
 ['Background jobs','Append `email` and `resize` to `jobs`, in order. Process `email` first by removing it from the left.',
 [['FIFO operations',(_,h)=>inOrder(h,'RPUSH jobs email|RPUSH jobs resize|LPOP jobs'),'Removing the first job returns `email`.'],['Only resize waiting',d=>JSON.stringify(d.get('jobs')?.value)==='["resize"]','Key explorer shows only `resize` in `jobs`.']]],
 ['Session management','Save `active` at `session:7` for `300` seconds. Check its remaining lifetime, then sign out by deleting the key.',
 [['Session created and checked',(_,h)=>inOrder(h,'SET session:7 active|EXPIRE session:7 300|TTL session:7'),'The terminal shows a remaining lifetime of up to `300` seconds.'],['Signed out',(d,h)=>!d.has('session:7')&&h.includes('DEL session:7'),'Deleting the session returns `1` while it exists, then `session:7` disappears from Key explorer.']]],
 ['Product cache','Simulate a cache miss for `product:1`. Read it before saving `notebook`, expire it after `120` seconds, then read it again.',
 [['Miss, write, timeout and hit',(_,h)=>inOrder(h,'GET product:1|SET product:1 notebook|EXPIRE product:1 120|GET product:1'),'The first read returns `(nil)`, and the last read returns `notebook`.'],['Fresh cached product',d=>d.get('product:1')?.value==='notebook'&&d.get('product:1').until>Date.now(),'Key explorer shows `product:1` = `notebook` with time remaining.']]]
]

const bank=topics.flatMap((_,i)=>quizFor(i))
let scores={miss:[],best:{},sessions:{}}
try{scores=JSON.parse(localStorage.getItem('redis-study')||'null')||scores}catch{}
function storeScores(){
 try{localStorage.setItem('redis-study',JSON.stringify(scores))}catch{}
}
function quizSidebar(active){
 const entry=(id,name)=>sidebarRow(name,'quiz',id,String(id)===active,scores.best[id]!=null)
 return '<h4>Quiz center</h4>'+entry('final','Final assessment')+entry('predict','Predict the output')+entry('review','Revision')+'<h4>Lesson quizzes</h4>'+lessons.map(([name],i)=>entry(i,name)).join('')
}
function quizView(id,title,html){
 $('projectPanel').hidden=true
 live=false
 const trackedQuizzes=['final','predict',...lessons.keys()]
 const completed=trackedQuizzes.filter(quizId=>scores.best[quizId]!=null).length
 sidebarProgress('Quiz progress',completed,trackedQuizzes.length)
 $('nextSteps').hidden=true
 $('course').innerHTML=quizSidebar(id)
 $('setup').hidden=true
 $('lesson').hidden=true
 $('tools').hidden=true
 const panel=$('quizPanel')
 panel.hidden=false
 panel.innerHTML=`<h1>${esc(title)}</h1>${html}`
 highlight('quizzes')
}
function quiz(id){
 if(id==='all')return quizView(id,'Quiz center','<p>Choose a quiz from the sidebar.</p>')
 let session=scores.sessions[id]
 if(!session){
   const questions=id==='review'?bank.filter(q=>scores.miss.includes(q.id)):
     id==='predict'?bank.filter(q=>q.kind.startsWith('Predict')):
     id==='final'?topics.map((_,i)=>quizFor(i)[(i+Math.floor(Math.random()*5))%5]):quizFor(+id)
   if(!questions.length)return quizView(id,'Revision','<h2>All caught up</h2><p>Questions you miss will appear here. Answer them correctly to clear them.</p><button class="primary" data-quiz="all">Browse quizzes</button>')
   session=scores.sessions[id]={ids:questions.map(q=>q.id),pos:0,points:0,answer:null}
   storeScores()
 }
 const {ids,pos,points,answer}=session
 const q=bank.find(item=>item.id===ids[pos])
 const title=({review:'Revision',predict:'Predict the output',final:'Final assessment'})[id]||lessons[+id][0]
 if(!q){
   if(id!=='review')scores.best[id]=Math.max(points,parseInt(scores.best[id])||0)+' / '+ids.length
   delete scores.sessions[id]
   storeScores()
   return quizView(id,title,`<h2>${points} / ${ids.length} correct</h2><p>${scores.miss.length} questions in revision.</p><button class="primary" data-quiz="${id}">${id==='review'?'Review again':'Retry quiz'}</button><button data-quiz="all">Quiz center</button>`)
 }
 const locked=answer!==null,ok=locked&&correct(q,answer)
 const options=[...new Set(q.choices||[])]
 const offset=(q.topic+Number(q.id.split('-')[1])+1)%3
 options.push(...options.splice(0,offset))
 const prompt=q.kind.startsWith('Predict')?'<p>Start with an empty database.</p><pre>'+esc(q.prompt.replaceAll('|','\n'))+'</pre>':'<h2>'+esc(q.prompt)+'</h2>'
 quizView(id,title,`<h5>${pos+1} / ${ids.length} · ${q.kind}</h5><progress value="${pos+Number(locked)}" max="${ids.length}"></progress>
 ${prompt}${q.choices?options.map((option,i)=>`<button class="pick ${locked&&option===q.answer?'right':locked&&option===answer?'wrong':''}" data-option="${i}" ${locked?'disabled':''}>${esc(option)}</button>`).join(''):
 `<form id="response"><input required autocomplete="off" aria-label="Your command" placeholder="Enter a Redis command" ${locked?'disabled':''}><button class="primary" ${locked?'disabled':''}>Check</button></form>`}
 ${locked?`<div role="status" class="feedback"><b>${ok?'Correct':'Try this answer'} · ${esc(q.answer)}</b><p>${esc(q.why)}</p></div><button id="advance" class="primary">${pos+1===ids.length?'See results':'Next question'} ${icon('ArrowRight')}</button>`:''}`)
 function submit(value){
   if(locked||!value.trim())return
   session.answer=value
   if(correct(q,value)){
     session.points++
     scores.miss=scores.miss.filter(x=>x!==q.id)
   }else if(!scores.miss.includes(q.id))scores.miss.push(q.id)
   storeScores();quiz(id)
 }
 if(q.choices)$('quizPanel').querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>submit(options[b.dataset.option]))
 else{
   const field=$('response').querySelector('input')
   field.value=answer||''
   $('response').onsubmit=e=>{e.preventDefault();submit(field.value)}
 }
 if(locked)$('advance').onclick=()=>{session.pos++;session.answer=null;storeScores();quiz(id)}
}
function exerciseText(text){
 return text.split('`').map((part,i)=>i%2?`<code>${esc(part)}</code>`:esc(part)).join('')
}
function exerciseView(i){
 const [name,brief,checks,seed]=exercises[i]
 if(!lab.actions){
   lab.actions=[]
   for(const line of seed||[])execute(lab.db,parse(line))
 }
 expire(lab.db)
 const results=checks.map(([,check])=>check(lab.db,lab.actions))
 const passed=!lab.mode&&results.every(Boolean)
 if(passed)lab.passed=true
 $('lesson').innerHTML=`<h5>Challenge · ${i+1}</h5><h1>${name}</h1>
 <p>${exerciseText(brief)}</p>${seed?'<p>The starting list is already loaded.</p>':''}
 <h3>Acceptance checks</h3>${checks.map(([text,,expected],j)=>`<article><i class="${results[j]?'complete':''}">${results[j]?icon('Check',14):j+1}</i><div><b>${text}</b><p><strong>Expected result</strong><br>${exerciseText(expected)}</p></div></article>`).join('')}
 <p>${passed?'Completed. Try another exercise.':'Run commands in the terminal. Checks update after each command. Use Reset for a fresh attempt.'}</p>
 <footer><button class="primary" data-exercise="${(i+1)%exercises.length}">Next exercise</button></footer>`
}
function visual(type,data){
 const chip=(label,value)=>`<span class="chip"><small>${esc(label)}</small>${esc(value)}</span>`
 if(type==='string')return chip('value',JSON.stringify(data))
 if(type==='zset')data.sort((a,b)=>a[1]-b[1])
 return data.map((v,i)=>{
   if(type==='hash'||type==='stream')return chip(v[0],type==='hash'?v[1]:v[1].join(' → '))
   if(type==='zset')return chip('#'+(i+1)+' · '+v[1],v[0])
   return chip(type==='set'?'∈':i,v)
 }).join(type==='list'?' → ':' ')
}
document.addEventListener('click',e=>{
 const button=e.target.closest('button')
 if(!button)return
 const data=button.dataset
 if(data.quiz!=null){
   quiz(data.quiz)
   document.body.classList.toggle('drawer',data.quiz==='all')
   window.scrollTo(0,0)
 }
 if(data.exercise!=null)openLab(-2-Number(data.exercise))
})
