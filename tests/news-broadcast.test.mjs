import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const source = await readFile(new URL('../game.js', import.meta.url), 'utf8');
const simulation = source.match(/\/\/<SIM>([\s\S]*?)\/\/<\/SIM>/)[1];
function engine() {
  const api = vm.createContext({MAPDATA:{countries:[{n:'场景',pop:100000,cl:'temp',w:1,hc:0.5,air:1,sea:1,c:[0,0],nb:[]}]}});
  vm.runInContext(simulation, api);
  return {api, state:api.newGame('bacteria',0,'easy')};
}

test('ordinary news appears in the shared broadcast queue and retains readable history', () => {
  const {api,state} = engine();state.day=8.5;
  api.addNews(state,'空气传播开始形成新增病例。');
  assert.equal(state.news[0],'第 8 天 · 空气传播开始形成新增病例。');
  assert.equal(state.flash.length,1);
  assert.equal(state.flash[0].kind,'news');
  assert.equal(state.flash[0].title,'第 8 天');
  assert.equal(state.flash[0].body,'空气传播开始形成新增病例。');
});

test('a detailed official report produces one broadcast, not a second plain news copy', () => {
  const {api,state} = engine();
  api.reportResponse(state,'国际协调组','交通调整','受影响地区实施临时出入限制。');
  assert.equal(state.flash.length,1);
  assert.equal(state.flash[0].kind,'bulletin');
  assert.equal(state.flash[0].priority,true);
  assert.equal(state.flash[0].body,'受影响地区实施临时出入限制。');
  assert.equal(state.news.length,1);
  assert.equal(state.responseReports.length,1);
  api.pushFlash(state,'国际协调组','交通调整','受影响地区实施临时出入限制。',true);
  assert.equal(state.flash.length,1,'Pending identical broadcasts must not repeat');
});

test('news bursts stay bounded and cannot displace priority reports', () => {
  const {api,state} = engine();
  for(let i=0;i<4;i++)api.pushFlash(state,'卫生部门','通报'+i,'措施'+i,true);
  for(let i=0;i<30;i++)api.addNews(state,'动态'+i);
  assert.equal(state.flash.length,7);
  assert.equal(state.flash.filter(item=>item.kind==='news').length,3);
  assert.deepEqual(Array.from(state.flash.slice(0,4),item=>item.title),['通报0','通报1','通报2','通报3']);
  assert.deepEqual(Array.from(state.flash.slice(4),item=>item.body),['动态27','动态28','动态29']);
  assert.equal(state.news.length,12);
});

test('important updates enter a full queue and priority order stays chronological', () => {
  const {api,state} = engine();
  for(let i=0;i<7;i++)api.pushFlash(state,'卫生部门','通报'+i,'措施'+i,true);
  api.pushFlash(state,'世界卫生组织','最新紧急通报','新的协调措施。',true);
  assert.equal(state.flash.length,7);
  assert.equal(state.flash[0].title,'通报1');
  assert.equal(state.flash.at(-1).title,'最新紧急通报');
  api.addNews(state,'普通动态');
  assert.equal(state.flash.length,7);
  assert(!state.flash.some(item=>item.kind==='news'));
  assert.match(state.news[0],/普通动态/,'News history remains available when priority reports fill the queue');
});
