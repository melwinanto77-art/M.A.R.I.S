const redirect = 'http://127.0.0.1:3000/spotify-callback.html';
let session: {token:string; expires:number; refresh:string; client:string} | null=null;
export const spotifyRedirect=redirect;
export const connected=()=>Boolean(session);
export function disconnect(){session=null;}
async function exchange(client:string, fields:Record<string,string>) {
  const response=await fetch('https://accounts.spotify.com/api/token',{
    method:'POST', body:new URLSearchParams({client_id:client,...fields}),
    signal:AbortSignal.timeout(12000)
  });
  const data=await response.json();
  if(!response.ok || !data.access_token) throw Error('Spotify login expired or denied. Connect again.');
  session={client,token:data.access_token,refresh:data.refresh_token || fields.refresh_token,expires:Date.now()+data.expires_in*1000};
}
export async function connect(client:string) {
  if(!/^[a-f0-9]{32}$/i.test(client)) throw Error('Enter the public 32-character Spotify app client ID.');
  const popup=window.open('about:blank','doomSpotify','width=520,height=730');
  if(!popup) throw Error('Allow pop-ups to connect Spotify.');
  const verifier=crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
  const state=crypto.randomUUID();
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  const challenge=btoa(String.fromCharCode(...new Uint8Array(digest))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const params=new URLSearchParams({client_id:client,redirect_uri:redirect,response_type:'code',state,
    code_challenge_method:'S256',code_challenge:challenge,scope:'user-modify-playback-state'});
  const code=await new Promise<string>((resolve,reject)=>{
    function cleanup(){window.removeEventListener('message',receive);clearInterval(timer);}
    function receive(event:MessageEvent) {
      if(event.source!==popup || event.origin!==new URL(redirect).origin || event.data?.kind!=='doom-spotify-auth') return;
      const result=new URLSearchParams(event.data.query);
      if(result.get('state')!==state) return;
      cleanup();
      if(!result.get('code')) reject(Error('Spotify connection cancelled.'));
      else resolve(result.get('code')!);
    }
    const start=Date.now();
    const timer=setInterval(()=>{
      if(popup.closed || Date.now()-start>180000){cleanup();reject(Error('Spotify connection cancelled or timed out.'));}
    },1500);
    window.addEventListener('message',receive);
    popup.location.href='https://accounts.spotify.com/authorize?'+params;
  });
  await exchange(client,{grant_type:'authorization_code',code,redirect_uri:redirect,code_verifier:verifier});
}
async function api(path:string,method='GET',body?:object) {
  if(!session) throw Error('Connect Spotify in Mission Hub first.');
  if(session.expires<Date.now()+30000) await exchange(session.client,{grant_type:'refresh_token',refresh_token:session.refresh});
  const response=await fetch('https://api.spotify.com/v1/'+path,{
    method,headers:{Authorization:'Bearer '+session.token,...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(12000)
  });
  if(response.status===401) disconnect();
  if(response.status===404) throw Error('Start Spotify on a device, play one track there, and retry.');
  if(response.status===403) throw Error('Spotify denied playback. Check Premium and app access.');
  if(response.status===429) throw Error('Spotify is rate limiting requests. Try later.');
  if(!response.ok) throw Error('Spotify request failed ('+response.status+'). Try reconnecting.');
  return method==='GET'?response.json():null;
}
export async function music(action:string,query:string) {
  if(action==='play' && query){
    const result=await api('search?type=track&limit=1&q='+encodeURIComponent(query));
    const track=result.tracks?.items?.[0];
    if(!track) throw Error('No track found. Include the artist name.');
    await api('me/player/play','PUT',{uris:[track.uri]});
    return 'Playback requested for '+track.name+' — '+track.artists.map((a:{name:string})=>a.name).join(', ');
  }
  await api('me/player/'+action,['next','previous'].includes(action)?'POST':'PUT');
  return 'Spotify accepted the '+action+' command.';
}
