// Small, synchronous Redis practice engine. Each workspace owns a separate Map.
const commands = {
 PING:['','Check the connection. Expect PONG.'],
 SET:['key value','Store a string, replacing any previous value and timeout.'],
 GET:['key','Read a string. A missing key returns (nil).'],
 DEL:['key','Remove a key. Returns the number removed.'],
 EXISTS:['key','Check whether a key exists (1 or 0).'],
 TYPE:['key','Inspect the data type of a key.'],
 DBSIZE:['','Count all keys in this workspace.'],
 INCR:['key','Add one to an integer string, starting from zero if absent.'],
 DECR:['key','Subtract one from an integer string.'],
 INCRBY:['key amount','Add an integer to a counter.'],
 EXPIRE:['key seconds','Set a timeout. Zero or less deletes the key.'],
 TTL:['key','Read seconds left. -1 means persistent and -2 means missing.'],
 PERSIST:['key','Remove a timeout.'],
 HSET:['key field value','Write a field. Returns 1 for a new field or 0 for an update.'],
 HGET:['key field','Read one field from a hash.'],
 HGETALL:['key','Read alternating field names and values.'],
 LPUSH:['key value','Insert at the front and return the new length.'],
 RPUSH:['key value','Append at the back and return the new length.'],
 LPOP:['key','Remove and return the first item.'],
 RPOP:['key','Remove and return the last item.'],
 LRANGE:['key start stop','Read an inclusive slice. Use 0 -1 for the whole list.'],
 SADD:['key member','Insert a unique member. A duplicate returns 0.'],
 SMEMBERS:['key','List all members in unspecified order.'],
 SISMEMBER:['key member','Test membership (1 or 0).'],
 ZADD:['key score member','Assign a numeric score. Returns the number of new members.'],
 ZRANGE:['key start stop','Read members in ascending score order, including stop.'],
 ZREVRANGE:['key start stop','Read members in descending score order.']
}
function parse(line){
 const parts=line.match(/"(?:\\.|[^"\\])*"|'[^']*'|[^\s"']+/g)
 if(!parts || parts.join(' ')!==line.trim().replace(/"(?:\\.|[^"\\])*"|'[^']*'|\s+/g,s=>s.trim()?s:' '))
   throw Error('Check your quotes and separate arguments with spaces.')
 const args=parts.map(s=>s.startsWith('"')?JSON.parse(s):s.startsWith("'")?s.slice(1,-1):s)
 args[0]=args[0].toUpperCase()
 return args
}
function expire(db){
 for(const [key,row] of db) if(row.until && row.until<=Date.now()) db.delete(key)
}
function integer(s){
 if(!/^(0|-?[1-9]\d*)$/.test(s)||!Number.isSafeInteger(+s)) throw Error('Expected a safe integer.')
 return +s
}
function single(db,args){
 expire(db)
 const [cmd,k,a,b]=args
 if(!Object.hasOwn(commands,cmd)) throw Error('Unknown or unsupported command. Type HELP for the command guide.')
 const syntax=(cmd+' '+commands[cmd][0]).trim()
 if(args.length!==syntax.split(' ').length) throw Error('Usage: '+syntax)
 const row=db.get(k)
 function value(type,initial){
   if(row && row.type!==type) throw Error('WRONGTYPE • This key holds a '+row.type+'. Try TYPE '+k)
   return row?.value??initial
 }
 function write(type,value){
   db.set(k,{type,value,until:cmd==='SET'?null:row?.until})
 }
 function slice(items){
   const start=integer(a),end=integer(b)
   return items.slice(start,end===-1?undefined:end+1)
 }
 switch(cmd){
 case 'PING': return 'PONG'
 case 'SET': write('string',a);return 'OK'
 case 'GET': return value('string')
 case 'TYPE': return row?.type??'none'
 case 'DEL': return +db.delete(k)
 case 'DBSIZE':return db.size
 case 'EXISTS':return +!!row
 case 'EXPIRE':{
   const seconds=integer(a)
   if(!row)return 0
   if(seconds<=0)db.delete(k)
   else row.until=Date.now()+seconds*1000
   return 1
 }
 case 'TTL':return !row?-2:row.until?Math.round((row.until-Date.now())/1000):-1
 case 'PERSIST':if(!row?.until)return 0
   delete row.until;return 1
 case 'INCR':case 'DECR':case 'INCRBY':{
   const n=integer(value('string','0'))+(cmd==='INCRBY'?integer(a):cmd==='DECR'?-1:1)
   integer(String(n));write('string',String(n));return n
 }
 case 'HSET':{
   const hash=value('hash',new Map()),fresh=!hash.has(a)
   write('hash',hash.set(a,b));return +fresh
 }
 case 'HGET':return value('hash')?.get(a)
 case 'HGETALL':return [...value('hash',[])].flat()
 case 'SADD':{
   const set=value('set',new Set()),fresh=!set.has(a)
   write('set',set.add(a));return +fresh
 }
 case 'SISMEMBER':return +!!value('set')?.has(a)
 case 'SMEMBERS':return [...value('set',[])]
 case 'LPUSH':case 'RPUSH':{
   const list=value('list',[])
   if(cmd==='LPUSH')list.unshift(a)
   else list.push(a)
   write('list',list);return list.length
 }
 case 'LPOP':case 'RPOP':{
   const list=value('list',[]),item=cmd==='LPOP'?list.shift():list.pop()
   if(!list.length)db.delete(k)
   return item
 }
 case 'LRANGE':return slice(value('list',[]))
 case 'ZADD':{
   if(!a.trim()||!Number.isFinite(+a))throw Error('Expected a numeric score.')
   const scores=value('zset',new Map()),fresh=!scores.has(b)
   write('zset',scores.set(b,+a));return +fresh
 }
 case 'ZRANGE':case 'ZREVRANGE':{
   const sorted=[...value('zset',[])].sort(([x,m],[y,n])=>m-n||(x<y?-1:1))
   if(cmd==='ZREVRANGE')sorted.reverse()
   return slice(sorted.map(([key])=>key))
 }
 }
}

const samples={
 PING:'', SET:'city Kochi', GET:'city', DEL:'city', EXISTS:'city', TYPE:'city', DBSIZE:'',
 INCR:'views', DECR:'views', INCRBY:'views 4', EXPIRE:'city 90', TTL:'city', PERSIST:'city',
 HSET:'profile name Lee', HGET:'profile name', HGETALL:'profile',
 LPUSH:'jobs first', RPUSH:'jobs last', LPOP:'jobs', RPOP:'jobs', LRANGE:'jobs 0 -1',
 SADD:'tags news', SMEMBERS:'tags', SISMEMBER:'tags news',
 ZADD:'scores 50 Ana', ZRANGE:'scores 0 -1', ZREVRANGE:'scores 0 0'
}
const basicCommands=Object.keys(commands)
Object.assign(commands,{
 SUBSCRIBE:['channel','Start a simulated second client listening on a channel.'],
 PUBLISH:['channel message','Deliver to active subscribers and count recipients.'],
 UNSUBSCRIBE:['channel','Disconnect the simulated listener from a channel.'],
 MULTI:['','Begin a transaction. Commands wait for EXEC.'],
 EXEC:['','Execute queued operations together and return their replies.'],
 DISCARD:['','Cancel a transaction without executing it.'],
 XADD:['key * field value','Append a stream entry with an automatic ID.'],
 XLEN:['key','Count entries in a stream.'],
 XRANGE:['key - +','Read a complete stream from oldest to newest.'],
 PIPELINE:['','Lab control • collect a batch without sending each command.'],
 SEND:['','Lab control • send the batch and collect ordered replies.']
})
Object.assign(samples,{SUBSCRIBE:'alerts',PUBLISH:'alerts hello',UNSUBSCRIBE:'alerts',
 MULTI:'',EXEC:'',DISCARD:'',XADD:'events * action login',XLEN:'events',XRANGE:'events - +',PIPELINE:'',SEND:''})

// Session state lives outside the keyspace. PIPELINE and SEND mimic client controls.
function execute(db,args,state=db){
 const [cmd,k,a,b,c]=args
 if(!Object.hasOwn(commands,cmd))throw Error('Unknown or unsupported command. Type HELP for the command guide.')
 const syntax=(cmd+' '+commands[cmd][0]).trim()
 if(args.length!==syntax.split(' ').length)throw Error('Usage: '+syntax)
 if(cmd==='MULTI'||cmd==='PIPELINE'){
   if(state.mode)throw Error('Finish the current batch first.')
   state.mode=cmd
   state.queue=[]
   return 'OK'
 }
 if(['EXEC','DISCARD','SEND'].includes(cmd)){
   if(state.mode!==(cmd==='SEND'?'PIPELINE':'MULTI'))throw Error('No matching batch open.')
   const pending=state.queue
   state.mode=null
   state.queue=[]
   if(cmd==='DISCARD')return 'OK'
   return pending.map(item=>{
     try{return execute(db,item,state)??null}catch(error){return 'Error: '+error.message}
   })
 }
 if(state.mode){
   state.queue.push(args)
   return state.mode==='MULTI'?'QUEUED':'BUFFERED'
 }
 if(['SUBSCRIBE','UNSUBSCRIBE','PUBLISH'].includes(cmd)){
   state.listeners??=[]
   if(cmd==='SUBSCRIBE'&&!state.listeners.includes(k))state.listeners.push(k)
   if(cmd==='UNSUBSCRIBE')state.listeners=state.listeners.filter(name=>name!==k)
   if(cmd!=='PUBLISH')return state.listeners.length
   if(!state.listeners.includes(k))return 0
   state.message=[k,a]
   return 1
 }
 if(['XADD','XLEN','XRANGE'].includes(cmd)){
   expire(db)
   const row=db.get(k)
   if(row&&row.type!=='stream')throw Error('WRONGTYPE • Expected a stream.')
   const entries=row?.value??[]
   if(cmd==='XLEN')return entries.length
   if(cmd==='XRANGE'){
     if(a!=='-'||b!=='+')throw Error('Usage: XRANGE key - +')
     return entries
   }
   if(a!=='*')throw Error('Use * for an automatic ID.')
   const [ms,seq]=(entries.at(-1)?.[0]||'0-0').split('-').map(Number)
   const now=Date.now()
   const id=now>ms?now+'-0':ms+'-'+(seq+1)
   entries.push([id,[b,c]])
   db.set(k,{...row,type:'stream',value:entries})
   return id
 }
 return single(db,args)
}
