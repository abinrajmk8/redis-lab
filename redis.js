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
function execute(db,args){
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
