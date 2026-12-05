// node scripts/balance-batch.mjs [first seed] [count per preset and difficulty] [day limit]
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';

const [first = '1', count = '24', days = '4000'] = process.argv.slice(2);
if (![first,count,days].every(x => Number.isSafeInteger(+x) && +x > 0)) {
  throw new Error('种子、局数和天数上限须为正整数');
}
const modes = ['bacteria','virus','fungus','parasite','covid','demon'];
const targets = {easy:80, normal:55, hard:30};
const jobs = modes.flatMap(mode => Object.keys(targets).map(diff => [mode,diff]));
const script = fileURLToPath(new URL('./balance-sim.mjs', import.meta.url));
async function check([mode,diff]) {
  const child = spawn(process.execPath,[script,mode,diff,first,count,days],{stdio:['ignore','pipe','inherit']});
  const finished = once(child,'close');
  const records = [];
  for await (const line of createInterface({input:child.stdout})) records.push(JSON.parse(line));
  const [code] = await finished;
  if (code !== 0 || records.length !== +count || !records.every(r=>r.replayed)) {
    throw new Error(mode + ' / ' + diff + ' 回放失败');
  }
  const wins = records.filter(r => r.status === 'win').length;
  const open = records.filter(r => r.status === 'unfinished').length;
  return {mode,diff,wins,runs:records.length,unfinished:open,target:targets[diff],
    percent:Math.round(1000 * wins / records.length) / 10};
}
const results = [];
let next = 0;
async function worker() {
  while (next < jobs.length) {
    const i = next++;
    results[i] = await check(jobs[i]);
  }
}
await Promise.all(Array.from({length:3},worker));
console.table(results);
