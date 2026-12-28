import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveThread,pastedThread} from '../lib/stories/au-import.ts';
const tweets='window.YTD.tweets.part0 = '+JSON.stringify([
 {tweet:{id_str:'103',in_reply_to_status_id_str:'101',full_text:'Resposta https://t.co/a',entities:{media:[{url:'https://t.co/a'}]}}},
 {tweet:{id_str:'101',full_text:'Início &amp; fim'}},
 {tweet:{id_str:'102',full_text:'Outra conversa'}},
 {tweet:{id_str:'104',in_reply_to_status_id_str:'103',full_text:'Fim'}}
])+';';
test('AU traces only replies under the selected tweet and flags missing media',()=>{
 const result=archiveThread(tweets,'https://x.com/autor/status/101?s=20');
 assert.deepEqual(result.map(i=>i.text),['Início & fim','Resposta','Fim']);
 assert.equal(result[1].media,true);
 assert.equal(archiveThread(tweets,'https://twitter.com/a/status/103').length,2);
});
test('AU rejects scripts and unrelated input',()=>{
 assert.throws(()=>archiveThread(tweets+'alert(1)','101'));
 assert.throws(()=>archiveThread(tweets,'999'));
 assert.throws(()=>archiveThread(tweets,'https://other.com/autor/status/101'));
});
test('AU paste keeps line breaks inside a post',()=>{
 assert.deepEqual(pastedThread(' A\nB\r\n\r\nC ').map(i=>i.text),['A\nB','C']);
});
