import {stripTypeScriptTypes} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const code=['team/roles','social/mentions','social/feed-links','database/d1-feed-read']
.map(p=>stripTypeScriptTypes(read('../../lib/'+p+'.ts').replace(/^import .*$/gm,''))).join('\n');
writeFileSync('/tmp/subjects.mjs',code+'\n'+read('worker.mjs').replace('CLIENT_SOURCE',()=>JSON.stringify(read('client.js'))));
