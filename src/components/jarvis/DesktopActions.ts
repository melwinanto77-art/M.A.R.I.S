import { connected, music } from './SpotifyControl';

const sites:Record<string,string>={
  spotify:'open.spotify.com',youtube:'www.youtube.com','youtube music':'music.youtube.com',
  gmail:'mail.google.com',google:'www.google.com',maps:'maps.google.com','google maps':'maps.google.com',
  whatsapp:'web.whatsapp.com',instagram:'www.instagram.com',chatgpt:'chatgpt.com',github:'github.com',
  linkedin:'www.linkedin.com',netflix:'www.netflix.com',amazon:'www.amazon.in',flipkart:'www.flipkart.com',
  facebook:'www.facebook.com',reddit:'www.reddit.com',twitter:'x.com',x:'x.com',discord:'discord.com/app',
  drive:'drive.google.com','google drive':'drive.google.com',calendar:'calendar.google.com',canva:'www.canva.com',
};
const search:Record<string,string>={
 google:'https://www.google.com/search?q=',youtube:'https://www.youtube.com/results?search_query=',
 spotify:'https://open.spotify.com/search/',maps:'https://www.google.com/maps/search/?api=1&query=',
 github:'https://github.com/search?q=',amazon:'https://www.amazon.in/s?k=',
};
let library:File[]=[];
let audio:HTMLAudioElement | undefined;
let index=-1;
export function loadMusic(files:File[]) {
  if(audio) {
    audio.pause();
    URL.revokeObjectURL(audio.src);
    audio.removeAttribute('src');
    audio=undefined;
  }
  library=files.filter(f=>/^(audio\/)|\.(mp3|ogg|m4a|wav|flac)$/i.test(f.type || f.name));
  index=-1;
  return library.length;
}
function normalize(text:string) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
async function playLocal(action:string,query:string):Promise<Result> {
  if(!library.length) return {content:'Choose audio files in Mission Hub ? System first.'};
  if(action==='pause') {
    audio?.pause();
    return {content:audio?'Local playback paused.':'No local song has started.'};
  }
  let next=index;
  if(query) {
    const match=normalize(query);
    next=library.findIndex(f=>normalize(f.name).includes(match));
    if(next<0 || !match) return {content:'No local filename matches ?'+query+'?. Type /songs to see the loaded tracks.'};
  } else if(index<0) next=0;
  else if(action==='next') next=(index+1)%library.length;
  else if(action==='previous') next=(index+library.length-1)%library.length;
  if(!audio || next!==index){
    if(audio){audio.pause();URL.revokeObjectURL(audio.src);}
    index=next;
    audio=new Audio(URL.createObjectURL(library[index]));
    audio.onended=()=>{if(index<library.length-1) void playLocal('next','').catch(()=>{});};
  } else if(query) audio.currentTime=0;
  await audio.play();
  return {content:'Playing '+library[index].name};
}

export type Action = {kind:'songs'}| {kind:'web';url:string}|{kind:'desktop';name:string}|{kind:'help'}|{kind:'music';action:string;query:string;local?:boolean;explicit?:boolean};
export function parseAction(raw:string):Action|null {
  const text=raw.trim().replace(/^hey doom[, ]+|^please /i,'').replace(/[.!?]+$/,'').trim();
  if(/^\/(commands|help)$/i.test(text)) return {kind:'help'};
  if(/^(\/apps|list apps|show my apps)$/i.test(text)) return {kind:'desktop',name:'list'};
  if(text.length>500 || /[\r\n]/.test(text)) return null;
  if(/^\/songs$/i.test(text)) return {kind:'songs'};
  const local=text.match(/^play local(?: (.+))?$/i);
  if(local) return {kind:'music',action:'play',query:local[1]||'',local:true};
  const combined=text.match(/^(?:open|launch) spotify(?: and|,)? play (.+)$/i) || text.match(/^spotify open panni (.+?) (?:song )?play pannu$/i);
  if(combined) return {kind:'music',action:'play',query:combined[1],explicit:true};
  const open=text.match(/^(?:open|launch|start|go to) (?:app |website )?(.+)$/i)?.[1] || text.match(/^(.+?) (?:open|launch) (?:pannu|pannunga|pannum)$/i)?.[1];
  if(open){
    const target=open.trim().toLowerCase().replace(/ app$/,'');
    if(target.startsWith('desktop ')) return {kind:'desktop',name:target.slice(8)};
    if(Object.hasOwn(sites,target)) return {kind:'web',url:'https://'+sites[target]};
    if(/^(?:https:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#][^\s\\]*)?$/i.test(open)){
      let url:URL;
      try {url=new URL(/^https:/i.test(open)?open:'https://'+open);} catch {return {kind:'help'};}
      return {kind:'web',url:url.href};
    }
    return {kind:'desktop',name:target.replace(/ app$/,'')};
  }
  const lookup=text.match(/^search (google|youtube|spotify|maps|amazon|github)(?: la)? (?:for )?(.+)$/i)
    || text.match(/^(google|youtube|spotify|maps|amazon|github)(?: la)? (.+?) search pannu$/i);
  if(lookup) return {kind:'web',url:search[lookup[1].toLowerCase()]+encodeURIComponent(lookup[2])};
  const generic=text.match(/^(?:google|search for) (.+)$/i);
  if(generic) return {kind:'web',url:search.google+encodeURIComponent(generic[1])};
  const cmd=text.match(/^(?:spotify(?: la)? )?(pause|resume|next|previous|play)(?: song| track| music)?(?: on spotify| spotify)?(?: pannu)?$/i);
  if(cmd) return {kind:'music',action:cmd[1].toLowerCase()==='resume'?'play':cmd[1].toLowerCase(),query:'',explicit:/spotify/i.test(text)};
  const song=text.replace(/^spotify(?: la)? /i,'').replace(/ on spotify$/i,'');
  const query=song.match(/^play (.+)$/i)?.[1] || song.match(/^(.+?) (?:song )?play (?:pannu|pannunga)$/i)?.[1];
  if(query) return {kind:'music',action:'play',query,explicit:/spotify/i.test(text)};
  return null;
}

export type Result={content:string;link?:string};
function website(url:string):Result {
  const tab=window.open('about:blank','_blank');
  if(!tab) return {content:'Browser blocked the new tab. Use the link below.',link:url};
  tab.opener=null;
  tab.location.replace(url);
  return {content:'Opened '+new URL(url).hostname,link:url};
}
export async function execute(action:Action,signal:AbortSignal):Promise<Result> {
  if(action.kind==='help') return {content:'Try /apps, open calculator, open spotify, open example.org, search YouTube for space, search maps for Chennai or play Believer on Spotify. Music controls: pause, resume, next, previous. Connect Spotify in Mission Hub for playback. For files, choose music in System, then try /songs or play local followed by a title.'};
  if(action.kind==='web') return website(action.url);
  if(action.kind==='desktop'){
    const response=await fetch('/api/desktop',{method:'POST',headers:{'Content-Type':'application/json','X-Doom-Action':'desktop'},body:JSON.stringify({name:action.name}),signal});
    if(response.status===403) throw Error('Open this dashboard directly on localhost:3000 to use Windows controls.');
    const result=await response.json();
    if(result.error) throw Error(result.error);
    return {content:result.apps?'Detected Windows apps — say “open” followed by a name.\n'+result.apps.join(' · '):'Launch requested for '+result.launched+'.'};
  }
  if(action.kind==='songs') return {content:library.length?library.map(f=>f.name).join(' ? '):'Choose audio files in Mission Hub ? System.'};
  const match=normalize(action.query);
  if(action.local || (!action.explicit && (action.query ? match && library.some(f=>normalize(f.name).includes(match)) : audio))){
    return playLocal(action.action,action.query);
  }
  const url=action.query?search.spotify+encodeURIComponent(action.query):'https://open.spotify.com/';
  if(!connected()){
    if(action.query) {
      const result=website(url);
      return {...result,content:'Spotify search only. Select a track or connect Spotify in Mission Hub for automatic playback.'};
    }
    return {content:'Connect Spotify in Mission Hub to control playback.',link:url};
  }
  try {return {content:await music(action.action,action.query)};}
  catch(e){return {content:e instanceof Error?e.message:'Spotify unavailable.',link:url};}
}
