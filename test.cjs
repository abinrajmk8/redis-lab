const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const assert=require('node:assert/strict')
const source=['redis','lessons'].map(n=>readFileSync(n+'.js','utf8')).join('\n')
const {execute,parse,lessons}=runInNewContext(source+';\n({execute,parse,lessons})')
let count=0
for(const lesson of lessons){
 const db=new Map()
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
