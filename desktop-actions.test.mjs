import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';

function source(name) {
  return stripTypeScriptTypes(readFileSync('src/components/jarvis/'+name+'.ts','utf8'));
}
const mod=code=>'data:text/javascript;base64,'+Buffer.from(code).toString('base64');
const spotify=mod(source('SpotifyControl')+'\nexport function simulate(){session={token:"test",expires:Date.now()+600000}}');
const {parseAction,execute,loadMusic}=await import(mod(source('DesktopActions').replace('./SpotifyControl',spotify)));
const signal=new AbortController().signal;
test('direct English and Tanglish commands',()=>{
  assert.equal(parseAction('spotify open pannu').url,'https://open.spotify.com');
  assert.equal(parseAction('open Spotify and play Believer').query,'Believer');
  assert.equal(parseAction('Spotify la Vaathi coming song play pannu').query,'Vaathi coming');
  assert.equal(parseAction('open notepad').name,'notepad');
  assert.equal(parseAction('open example.org').url,'https://example.org/');
  assert.equal(parseAction('search youtube for a & b').url,'https://www.youtube.com/results?search_query=a%20%26%20b');
  assert.equal(parseAction('How do I open notepad?'),null);
  assert.equal(parseAction('open calculator\nopen notepad'),null);
});
test('Spotify search and playback requests using mocked Spotify responses',async()=>{
  const service=await import(spotify);
  const calls=[];
  const previous=globalThis.fetch;
  service.simulate();
  try {
    globalThis.fetch=async(url,options)=>{
      calls.push([url,options.method,options.body]);
      return options.method==='GET'?Response.json({tracks:{items:[{name:'Test',uri:'spotify:track:example',artists:[{name:'Artist'}]}]}}):new Response(null,{status:204});
    };
    for(const cmd of ['open spotify and play Test','pause','resume','next','previous']) await execute(parseAction(cmd),signal);
    assert.deepEqual(calls.map(([url])=>url.split('/').pop().split('?')[0]),['search','play','pause','play','next','previous']);
    assert.deepEqual(JSON.parse(calls[1][2]),{uris:['spotify:track:example']});
  } finally { globalThis.fetch=previous; service.disconnect(); }
});
test('local audio selection, pause, resume and queue with mock player',async()=>{
  globalThis.Audio=class {constructor(url){this.src=url} play(){} pause(){} removeAttribute(){}};
  loadMusic(['First','Last'].map(x=>new File([],x+'.mp3',{type:'audio/mpeg'})));
  try {
    for(const [cmd,expected] of [['play First','First'],['pause','paused'],['resume','First'],['next','Last'],['previous','First']]){
      assert.ok((await execute(parseAction(cmd),signal)).content.includes(expected));
    }
  } finally {loadMusic([]);delete globalThis.Audio;}
});
