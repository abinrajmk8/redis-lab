const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const assert=require('node:assert/strict')
const source=['redis','lessons'].map(n=>readFileSync(n+'.js','utf8')).join('\n')
const {execute,parse,lessons,notes}=runInNewContext(source+';\n({execute,parse,lessons,notes})')
let count=0
assert.equal(notes.length,lessons.length)
for(const [index,lesson] of lessons.entries()){
 const db=new Map()
 const examples=notes[index][2]
 const taskKeys=new Set(lesson.slice(3).map(task=>parse(task[2])[1]))
 for(const line of examples){
   const args=parse(line)
   assert(!args[1]||!taskKeys.has(args[1]),line+' conflicts with a lesson key')
   execute(db,args)
 }
 for(const [, ,line,expected] of lesson.slice(3)){
   const reply=execute(db,parse(line))
   if(typeof expected==='function') assert(expected(reply),line)
   else if(expected!==undefined) assert.deepEqual(reply,expected,line)
   count++
 }
}
const db=new Map()
const run=line=>execute(db,parse(line))
assert.equal(run('get missing'),undefined)
assert.equal(run('SET title "hello world"'),'OK')
assert.equal(run('GET title'),'hello world')
assert.throws(()=>run('INCR title'))
assert.throws(()=>run('RPUSH title job'),/WRONGTYPE/)
assert.throws(()=>run('SET a'),/Usage/)
assert.throws(()=>run('SET a "broken'))
assert.throws(()=>run('UNKNOWN'))
run('EXPIRE title 60')
assert(run('TTL title')>0)
db.get('title').until=Date.now()-1
assert.equal(run('TTL title'),-2)
assert.equal(run('DBSIZE'),0)
run('SET key 10')
run('EXPIRE key 60')
run('INCR key')
assert(run('TTL key')>0)
run('SET key 20')
assert.equal(run('TTL key'),-1)
console.log(lessons.length+' lessons and '+count+' tasks passed, including additional error and expiry checks.')

const practice=readFileSync('practice.js','utf8').split("document.addEventListener('click'")[0]
const {bank,correct,exercises,samples,commands}=runInNewContext(source+';\n'+practice+';\n({bank,correct,exercises,samples,commands})')
assert.equal(bank.length,lessons.length*5)
for(const q of bank){
 assert(correct(q,q.answer))
 assert(!correct(q,'wrong answer'))
 if(q.choices)assert.equal(new Set(q.choices).size,3,q.prompt)
 if(q.kind.startsWith('Predict')){
   const db=new Map()
   const result=q.prompt.split('|').map(line=>execute(db,parse(line))).at(-1)
   assert.equal(result==null?'(nil)':JSON.stringify(result),q.answer,q.prompt)
 }
}
for(const cmd in commands)assert(Object.hasOwn(samples,cmd))
const solutions=[
 'SADD visitors Jo|SADD visitors Lee|SADD visitors Jo',
 'RPOP line',
 'MULTI|SET status live|INCR releases|EXEC',
 'HSET cart:7 pen 1|HSET cart:7 book 2|HSET cart:7 pen 3',
 'ZADD scores 18 Ana|ZADD scores 25 Mo|ZREVRANGE scores 0 0',
 'INCR calls|EXPIRE calls 60|INCR calls|INCR calls',
 'RPUSH jobs email|RPUSH jobs resize|LPOP jobs',
 'SET session:7 active|EXPIRE session:7 300|TTL session:7|DEL session:7',
 'GET product:1|SET product:1 notebook|EXPIRE product:1 120|GET product:1'
]
exercises.forEach(([name,,checks,seed=[]],i)=>{
 const db=new Map()
 seed.forEach(line=>execute(db,parse(line)))
 assert(!checks.every(([,test])=>test(db,[])),name)
 const actions=solutions[i].split('|')
 actions.forEach(line=>execute(db,parse(line)))
 assert(checks.every(([,test])=>test(db,actions)),name)
})
console.log(bank.length+' questions and '+exercises.length+' exercises passed.')
