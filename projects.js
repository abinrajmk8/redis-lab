// Project files are displayed as text. Only the learner's local Node process runs them.
const boxOfficeFiles = {
  'api.mjs': `import express from 'express'
import { db } from './db.mjs'

const app = express()
app.use(express.json())
app.get('/health', async (req, res) => {
  if (!db.isReady) return res.sendStatus(503)
  res.send(await db.ping())
})
app.get('/events', async (req, res) => {
  const ids = await db.zRangeByScore('schedule', Date.now(), '+inf')
  res.json(await Promise.all(ids.map(id => db.hGetAll('event:' + id))))
})

// Register booking routes here

app.use((error, req, res, next) => {
  console.error(error.message)
  res.sendStatus(error.status || (db.isReady ? 500 : 503))
})
app.listen(3187, '127.0.0.1')`,

  'changes.txt': `import { changeHold } from './transition.mjs'
app.post('/holds/:id/:action', changeHold)`,

  'db.mjs': `import { createClient } from 'redis'

export const db = createClient({
  url: process.env.REDIS_URL || 'redis://127.0.0.1:6380',
  disableOfflineQueue: true
})
db.on('error', error => console.error(error.message))
await db.connect()`,

  'holds.mjs': `import { db } from './db.mjs'

const reserve = \`
local event, hold, deadlines = KEYS[1], KEYS[2], KEYS[3]
local id, qty = ARGV[1], tonumber(ARGV[2])
if redis.call('EXISTS', hold) == 1 then
  if redis.call('HGET', hold, 'event') ~= event or
     redis.call('HGET', hold, 'qty') ~= ARGV[2] then
    return 409
  end
  return 200
end
local free = redis.call('HGET', event, 'available')
if not free then return 404 end
if tonumber(free) < qty then return 409 end
local deadline = tonumber(ARGV[3]) + 60000
redis.call('HINCRBY', event, 'available', -qty)
redis.call('HINCRBY', event, 'held', qty)
redis.call('HSET', hold, 'id', id, 'event', event,
  'qty', qty, 'state', 'pending', 'deadline', deadline)
redis.call('ZADD', deadlines, deadline, id)
return 201
\`

export async function createHold(req, res) {
  const id = req.get('Idempotency-Key')
  const { event, qty } = req.body || {}
  if (!id || !/^[\\w-]{1,64}$/.test(id) ||
      typeof event !== 'string' || !/^\\d+$/.test(event) ||
      !Number.isSafeInteger(qty) || qty < 1) return res.sendStatus(400)
  const key = 'hold:' + id
  const status = await db.eval(reserve, {
    keys: ['event:' + event, key, 'deadlines'],
    arguments: [id, String(qty), String(Date.now())]
  })
  if (status >= 400) return res.sendStatus(status)
  res.status(status).json(await db.hGetAll(key))
}`,

  'publish.txt': `if target == 'confirmed' then
  redis.call('XADD', KEYS[3], '*', 'hold', id, 'event', event, 'qty', qty)
end`,

  'routes.txt': `import { createHold } from './holds.mjs'
app.post('/holds', createHold)`,

  'seed.mjs': `import { db } from './db.mjs'

for (const [id, title, days] of [
  ['101', 'Jazz Night', 2],
  ['102', 'Film Club', 1],
  ['103', 'Open Mic', 3]
]) {
  const start = Date.now() + days * 86400000
  const key = 'event:' + id
  if (await db.exists(key)) continue
  await db.multi()
    .hSet(key, { id, title, start, capacity: 20,
      available: 20, held: 0, sold: 0 })
    .zAdd('schedule', { score: start, value: id })
    .exec()
}
await db.quit()`,

  'sweep.mjs': `import { setTimeout as wait } from 'node:timers/promises'
import { db } from './db.mjs'
import { transition } from './transition.mjs'

while (true) {
  const due = await db.zRangeByScore('deadlines', '-inf', Date.now(),
    { LIMIT: { offset: 0, count: 100 } })
  for (const id of due) await transition(id, 'expired')
  await wait(500)
}`,

  'test.mjs': `import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { db } from './db.mjs'

const base = 'http://127.0.0.1:3187/holds'
const event = String(Date.now())
const key = 'event:' + event
await db.hSet(key, { capacity: 20, available: 20, held: 0, sold: 0 })
const run = randomUUID()
const start = Date.now()
const results = await Promise.all(Array.from({ length: 100 }, (_, i) =>
  fetch(base, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': run + i },
    body: JSON.stringify({ event, qty: 1 })
  })
))
const holds = await Promise.all(results.filter(r => r.status === 201).map(r => r.json()))
assert.equal(holds.length, 20)
assert.equal(results.filter(r => r.status === 409).length, 80)
console.log('20 accepted, 80 rejected in', Date.now() - start, 'ms')
async function inventory(expected) {
  const row = await db.hGetAll(key)
  const counts = [row.available, row.held, row.sold].map(Number)
  assert.deepEqual(counts, expected)
  assert.equal(counts.reduce((a, b) => a + b), Number(row.capacity))
}
await inventory([0, 20, 0])
if (process.argv.includes('--full')) {
  for (const [i, hold] of holds.slice(0, 15).entries()) {
    const action = i < 10 ? 'confirm' : 'cancel'
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await fetch(base + '/' + hold.id + '/' + action, { method: 'POST' })
      assert.equal(response.status, 200)
    }
  }
  await inventory([5, 5, 10])
  console.log('Restart the confirmation worker now. Waiting for expiry…')
  await wait(65000)
  await inventory([10, 0, 10])
  const entries = await db.xRange('bookings', '-', '+')
  const bookings = entries.filter(entry => entry.message.event === key)
  assert.equal(bookings.length, 10)
  for (const hold of holds.slice(0, 10)) {
    const entry = bookings.find(item => item.message.hold === hold.id)
    assert.ok(entry)
    assert.equal(await db.get('receipt:' + entry.id), hold.id)
  }
  console.log('Inventory balanced. 10 confirmations, 0 duplicates.')
}
await db.quit()`,

  'transition.mjs': `import { db } from './db.mjs'

const script = \`
local hold, deadlines = KEYS[1], KEYS[2]
local id, target = ARGV[1], ARGV[2]
local state = redis.call('HGET', hold, 'state')
if not state then return 'missing' end
if state ~= 'pending' then return state end
local now = redis.call('TIME')
local ms = now[1] * 1000 + math.floor(now[2] / 1000)
if ms >= tonumber(redis.call('HGET', hold, 'deadline')) then
  target = 'expired'
elseif target == 'expired' then
  return state
end
local event = redis.call('HGET', hold, 'event')
local qty = tonumber(redis.call('HGET', hold, 'qty'))
local field = target == 'confirmed' and 'sold' or 'available'
redis.call('HINCRBY', event, 'held', -qty)
redis.call('HINCRBY', event, field, qty)
redis.call('HSET', hold, 'state', target)
redis.call('ZREM', deadlines, id)
redis.call('EXPIRE', hold, 86400)
-- Publish here in milestone 4
return target
\`

export function transition(id, target) {
  return db.eval(script, {
    keys: ['hold:' + id, 'deadlines', 'bookings'],
    arguments: [id, target]
  })
}

export async function changeHold(req, res) {
  const target = { confirm: 'confirmed', cancel: 'canceled' }[req.params.action]
  if (typeof target !== 'string') return res.sendStatus(400)
  const state = await transition(req.params.id, target)
  if (state === 'missing') return res.sendStatus(404)
  res.status(state === target ? 200 : 409).json({ state })
}`,

  'worker.mjs': `import { db } from './db.mjs'

try {
  await db.xGroupCreate('bookings', 'mail', '0', { MKSTREAM: true })
} catch (error) {
  if (!error.message.startsWith('BUSYGROUP')) throw error
}

// One worker with a stable name can resume its own pending entries.
let cursor = '0'
while (true) {
  const replies = await db.xReadGroup('mail', 'sender',
    { key: 'bookings', id: cursor }, { COUNT: 10, BLOCK: 2000 })
  const messages = replies?.[0]?.messages || []
  if (!messages.length) cursor = '>'
  for (const { id, message } of messages) {
    const saved = await db.set('receipt:' + id, message.hold, { NX: true })
    if (saved && process.env.CRASH === '1') process.exit(1)
    await db.xAck('bookings', 'mail', id)
    console.log(message.hold, saved ? 'recorded' : 'already recorded')
  }
}`,

}

const reserveCommand = `curl -i http://127.0.0.1:3187/holds \\
  -H 'Content-Type: application/json' \\
  -H 'Idempotency-Key: demo1' \\
  -d '{"event":"101","qty":2}'`

const boxOffice = {
 id:'box-office', title:'Redis Box Office',
 summary:'Build a ticket booking API that protects the last available seats, releases abandoned holds and delivers confirmations after a worker restart.',
 files:boxOfficeFiles,
 milestones:[
  {title:'Connect and browse', hours:3, tasks:[
   {id:'setup', title:'Start a dedicated Redis instance',
    body:'Use a local terminal with Bash or Zsh (Windows users can use WSL), curl, Node.js 22 or 24 with npm, and a running Docker engine. Install missing tools using the links below. Run all commands outside the simulator. Open additional terminals in the same folder as you go.',
    links:[['Node.js','https://nodejs.org/en/download'],['Docker','https://docs.docker.com/get-started/get-docker/'],['WSL','https://learn.microsoft.com/windows/wsl/install']],
    run:`node -v
docker version
mkdir redis-box-office
cd redis-box-office
npm init -y
npm install express@5 redis@5
docker run -d --name box-office -p 127.0.0.1:6380:6379 redis:7-alpine
docker exec box-office redis-cli PING`,
    expected:'Redis replies PONG. Keep this container for all five milestones.',
    hint:'If you already created the container, run docker start box-office. If port 6380 is busy, change the host port and export REDIS_URL=redis://127.0.0.1:YOUR_PORT in every terminal.'},
   {id:'catalog', title:'Build the event index',
    body:'Create the files below in redis-box-office. Share one Redis client per process. Store each event in a hash and index its ID in schedule by start time in Unix milliseconds. Seed once, then compare the sorted index with a single event record.',
    files:['db.mjs','seed.mjs'],
    run:`node seed.mjs
docker exec box-office redis-cli ZRANGE schedule 0 -1
docker exec box-office redis-cli HGETALL event:101`,
    expected:'The index returns 102, 101, 103. Jazz Night has 20 available, 0 held and 0 sold.',
    hint:'A sorted set orders by score. Keep the event details in the hash so a title change does not affect that order. Seeding skips existing IDs.'},
   {id:'health',title:'Serve the upcoming shows',
    body:'Create api.mjs and start it with node api.mjs. Leave it running. In a second terminal, check both endpoints. The last three commands test the API while Redis is offline and bring Redis back. Wait for reconnection and retry the health check.',
    files:['api.mjs'],
    run:`curl -i http://127.0.0.1:3187/health
curl http://127.0.0.1:3187/events
docker stop box-office
curl -i http://127.0.0.1:3187/health
docker start box-office`,
    expected:'Health returns 200 with PONG, then 503 during the outage, then 200 again. The events array begins with Film Club.',
    hint:'Check db.isReady before sending PING. Disabling the offline queue keeps a disconnected client from holding the request open.'}
  ]},
  {title:'Reserve tickets safely',hours:5,tasks:[
   {id:'reserve',title:'Make one atomic reservation',
    body:'Use the request key as the hold ID. Inside one Lua script, check for a retry before reading inventory. Move the quantity from available to held, write the pending hold and add its 60-second deadline to a sorted set. Create holds.mjs and insert the route below at the comment in api.mjs. Restart the API with Ctrl+C followed by node api.mjs.',
    files:['holds.mjs',['Insert in api.mjs','routes.txt']],
    run:reserveCommand+'\ndocker exec box-office redis-cli HMGET event:101 available held',
    expected:'HTTP 201 with id demo1, state pending, qty 2 and a deadline. Available and held are 18 and 2.',
    hint:'Redis runs the script without interleaving other clients. Validate the inputs before changing any keys. A script error does not undo earlier writes.'},
   {id:'retry',title:'Handle retries and conflicts',
    body:'Repeat the same request, then reuse the ID with a different quantity. Try a negative quantity and a request for 21 tickets with a fresh ID. Inspect the inventory after all four requests.',
    run:reserveCommand+'\n'+reserveCommand.replace('"qty":2','"qty":3'),
    expected:'The retry returns 200 with the original deadline. A changed quantity returns 409, a negative one returns 400 and insufficient stock returns 409. Inventory stays at 18 available and 2 held.',
    hint:'Expiry cleanup arrives in the next milestone. Until then the deadline is recorded but no worker releases the tickets.'},
   {id:'load',title:'Compete for the last ticket',
    body:'Create test.mjs. Each run creates a separate test event with 20 tickets outside the public schedule. Send 100 one-ticket requests in parallel. Keep the full scenario for milestone 5.',
    files:['test.mjs'],run:'node test.mjs',
    expected:'20 accepted, 80 rejected, followed by elapsed milliseconds. The inventory assertion passes with 0 available, 20 held and 0 sold.',
    hint:'Use a unique idempotency key per customer. Sharing one key would test retries instead of demand.'}
  ]},
  {title:'Manage the booking lifecycle',hours:5,tasks:[
   {id:'transition',title:'Confirm or cancel a pending hold',
    body:'Create transition.mjs and append the route below the first booking route in api.mjs. Restart the API. Use a fresh ID and confirm within 60 seconds. Repeat the confirmation and then try canceling. Repeat with a second ID and cancel first.',
    files:['transition.mjs',['Add to api.mjs','changes.txt']],
    run:reserveCommand.replace('demo1','sale1')+`
curl -i -X POST http://127.0.0.1:3187/holds/sale1/confirm
curl -i -X POST http://127.0.0.1:3187/holds/sale1/cancel
docker exec box-office redis-cli HGET event:101 sold`,
    expected:'Confirmation returns 200 and confirmed. A repeat leaves sold at 2. Cancellation after confirmation returns 409. Canceling a pending hold restores its tickets once.',
    hint:'Only pending holds can move stock. Retain finished records for 24 hours to recognize retries within that window.'},
   {id:'expire',title:'Release abandoned tickets',
    body:'Create sweep.mjs and run node sweep.mjs in a separate terminal. Let it clear earlier holds, then create a fresh one and wait for its deadline. Keep the sweeper running.',
    files:['sweep.mjs'],run:reserveCommand.replace('demo1','late1')+`
sleep 62
docker exec box-office redis-cli HGET hold:late1 state
docker exec box-office redis-cli ZSCORE deadlines late1`,
    expected:'The hold is expired and its deadline is absent. Available increases by 2 and held falls by 2.',
    hint:'Keep the quantity until the worker releases it. A TTL on the pending record alone would lose that information.'},
   {id:'race',title:'Race confirmation against expiry',
    body:'Run the following with the sweeper active. Compare the state and counters. Try again with a fresh ID and a 59-second delay to see the other outcome.',
    run:reserveCommand.replace('demo1','race1')+`
sleep 60
curl -i -X POST http://127.0.0.1:3187/holds/race1/confirm
docker exec box-office redis-cli HMGET event:101 available held sold`,
    expected:'At or after the deadline, confirmation returns 409 and expired. An earlier confirmation can succeed once. The three counters sum to 20 in either case.',
    hint:'Use Redis TIME in the transition. An overdue hold must be rejected even if the sweeper has not reached it.'}
  ]},
  {title:'Deliver confirmations',hours:5,tasks:[
   {id:'publish',title:'Publish a booking event',
    body:'Replace the publish comment inside the Lua script in transition.mjs. Emit a stream entry when a hold becomes confirmed. Restart the API. Leave the confirmation worker offline and confirm twice.',
    files:[['Insert in transition.mjs','publish.txt']],
    run:reserveCommand.replace('demo1','mail1')+`
curl -X POST http://127.0.0.1:3187/holds/mail1/confirm
curl -X POST http://127.0.0.1:3187/holds/mail1/confirm
docker exec box-office redis-cli XRANGE bookings - +`,
    expected:'One entry for mail1 contains event:101 and qty 2. A duplicate confirmation adds no entry.',
    hint:'Place XADD after the pending-state guard and before the script returns. A separate API call could be lost if the process stops after confirming.'},
   {id:'recover',title:'Recover a delivery after a crash',
    body:'Create worker.mjs. Use one named consumer to record a simulated receipt per stream ID. Run it once with a deliberate exit after writing the receipt but before acknowledging. Inspect pending entries, restart normally and leave it running. Repeat the pending check from another terminal.',
    files:['worker.mjs'],run:`CRASH=1 node worker.mjs
docker exec box-office redis-cli XPENDING bookings mail
node worker.mjs`,
    expected:'The first process exits with code 1. One message is pending on a fresh stream. Restart prints “mail1 already recorded” and the pending count drops to 0.',
    hint:'Read from 0 to recover this consumer’s pending work before switching to > for new messages. SET NX prevents a second receipt when the same message is retried.'}
  ]},
  {title:'Verify the full system',hours:4,tasks:[
   {id:'verify',title:'Run the complete booking scenario',
    body:'Keep the API and sweeper running. Stop the confirmation worker with Ctrl+C. Start the full test below, then restart node worker.mjs in its terminal when prompted. The test waits 65 seconds for five holds to expire.',
    run:'node test.mjs --full',
    expected:'20 accepted, 80 rejected. After 10 sales, 5 cancellations and 5 expirations, inventory is 10 available, 0 held and 10 sold. The script prints “Inventory balanced. 10 confirmations, 0 duplicates.”',
    hint:'If held stays above zero, check the sweeper and ZCARD deadlines. If receipts are missing, check the worker logs and XPENDING bookings mail.'},
   {id:'audit',title:'Check the evidence and shut down',
    body:'Run the full test again with both workers online. Compare elapsed time and verify that retries still produce one receipt per sale. Inspect the latest event and its receipt by replacing STREAM_ID with the returned entry ID. Stop all three Node processes with Ctrl+C, then run docker stop box-office. Resume with docker start box-office and restart the processes.',
    run:`docker exec box-office redis-cli XREVRANGE bookings + - COUNT 1
docker exec box-office redis-cli GET receipt:STREAM_ID
docker exec box-office redis-cli XPENDING bookings mail`,
    expected:'The receipt matches the hold ID in the stream. Pending count is 0 and the second test passes with the same inventory totals.',
    hint:'Each run uses its own event. Record the elapsed time alongside the counts so a fast run with incorrect totals cannot pass.'}
  ]}
 ]
}

const projectCatalog = [boxOffice]
let selectedProject = boxOffice
let milestoneIndex = 0
const verifiedTasks = new Set()
try {
 const saved = JSON.parse(localStorage.getItem('redis-projects-v1') || '[]')
 if (Array.isArray(saved)) saved.forEach(key => verifiedTasks.add(key))
} catch {}

function taskKey(task) {
 return selectedProject.id + '/' + task.id
}

function projectSidebar() {
 const {milestones} = selectedProject
 const done = task => verifiedTasks.has(taskKey(task))
 const tasks = milestones.flatMap(stage => stage.tasks)
 sidebarProgress('Project progress', tasks.filter(done).length, tasks.length)
 const options = projectCatalog.map(project =>
   `<option value="${project.id}" ${project===selectedProject?'selected':''}>${esc(project.title)}</option>`)
 $('course').innerHTML = `<label for="projectChoice">Project</label>
   <select id="projectChoice">${options.join('')}</select><h4>Milestones</h4>` +
   milestones.map((stage,i) => sidebarRow(stage.title,'milestone',i,i===milestoneIndex,stage.tasks.every(done))).join('')
 $('projectChoice').onchange = event => {
   selectedProject = projectCatalog.find(project => project.id===event.target.value)
   openProject(0)
 }
}

function projectCode(title, code) {
 return `<div class="projectCode"><div>${esc(title)}<button type="button" data-copy aria-label="Copy ${esc(title)}">Copy</button></div>
 <pre tabindex="0" aria-label="${esc(title)}">${esc(code)}</pre></div>`
}

function projectTask(task, i) {
 const links = (task.links || []).map(([text,url]) => `<a href="${url}">${text}</a>`).join(' · ')
 const files = (task.files || []).map(file => {
   const [title,key] = Array.isArray(file) ? file : [file,file]
   return `<details><summary>${title}</summary>${projectCode(title,selectedProject.files[key])}</details>`
 })
 return `<section class="projectTask"><h3>${milestoneIndex+1}.${i+1} &nbsp;${esc(task.title)}</h3>
 <p>${esc(task.body)}</p>${links}
 ${files.join('')}${projectCode('Terminal',task.run)}
 <details><summary>Hint</summary><p>${esc(task.hint)}</p></details>
 <label class="acceptance"><input type="checkbox" data-check="${taskKey(task)}" ${verifiedTasks.has(taskKey(task))?'checked':''}>
 <span><b>Expected result</b><br>${esc(task.expected)}</span></label></section>`
}

function openProject(index = milestoneIndex) {
 live=false
 milestoneIndex=index
 for(const id of ['quizPanel','setup','lesson','tools','nextSteps']) $(id).hidden=true
 highlight('projects')
 document.body.classList.remove('drawer')
 projectSidebar()
 const {title,summary,milestones}=selectedProject
 const stage=milestones[index]
 const totalHours=milestones.reduce((sum,item)=>sum+item.hours,0)
 const panel=$('projectPanel')
 panel.hidden=false
 panel.innerHTML=`<div class="projectMeta">Intermediate · ${totalHours} hours · ${milestones.length} milestones</div>
 <h1 tabindex="-1">${esc(title)}</h1>
 ${index===0?`<p>${esc(summary)}</p><p>Check each expected result after verifying it locally. Progress saves in this browser.</p>`:''}
 <label for="stageChoice">Milestone</label>
 <select id="stageChoice">${milestones.map((item,i)=>`<option value="${i}" ${index===i?'selected':''}>${i+1}. ${esc(item.title)}</option>`).join('')}</select>
 <h2>${esc(stage.title)} <span>· ${stage.hours} hours</span></h2>
 ${stage.tasks.map(projectTask).join('')}
 <footer>${index>0?`<button data-milestone="${index-1}">Previous</button>`:''}
 ${index<milestones.length-1?`<button class="primary" data-milestone="${index+1}">Next milestone</button>`:''}</footer>`
 $('stageChoice').onchange = event => openProject(Number(event.target.value))
 panel.querySelector('h1').focus({preventScroll:true})
 window.scrollTo(0,0)
}

document.addEventListener('click', async event => {
 const button=event.target.closest('button')
 if(!button)return
 if(button.dataset.milestone!=null)openProject(Number(button.dataset.milestone))
 if(button.hasAttribute('data-copy')){
   const block=button.parentElement.nextElementSibling
   try{
     await navigator.clipboard.writeText(block.textContent)
     button.textContent='Copied'
     $('projectStatus').textContent='Copied to clipboard.'
   }catch{
     const range=document.createRange()
     range.selectNodeContents(block)
     window.getSelection().removeAllRanges()
     window.getSelection().addRange(range)
     $('projectStatus').textContent='Text selected. Use your device’s Copy command.'
   }
 }
})
document.addEventListener('change',event=>{
 const key=event.target.dataset.check
 if(!key)return
 if(event.target.checked)verifiedTasks.add(key)
 else verifiedTasks.delete(key)
 projectSidebar()
 const progress=$('progress').querySelector('progress')
 $('projectStatus').textContent=progress.value===progress.max?'Project complete':progress.value+' of '+progress.max+' tasks verified'
 try{
   localStorage.setItem('redis-projects-v1',JSON.stringify([...verifiedTasks]))
 }catch{
   $('projectStatus').textContent='Progress could not be saved in this browser.'
 }
})
