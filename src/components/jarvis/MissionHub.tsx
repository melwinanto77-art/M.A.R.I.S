'use client';

import { useEffect, useRef, useState } from 'react';
import { Command, X, Search, Plus, Trash2, Download, ArrowUpRight, Check, Copy } from 'lucide-react';
import { loadMusic } from './DesktopActions';
import { connect, connected, disconnect, spotifyRedirect } from './SpotifyControl';
import { useJarvis } from './JarvisProvider';

type Mission = { id: string; text: string; done: boolean };
const tabs = ['Commands', 'Missions', 'Notes', 'History', 'Clocks', 'System'] as const;
type Tab = typeof tabs[number];
const cities = [['Chennai','Asia/Kolkata'],['Tokyo','Asia/Tokyo'],['Dubai','Asia/Dubai'],['London','Europe/London'],['New York','America/New_York'],['UTC','UTC']];
const key = 'doom.workspace.v1';

function WorldClocks() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return <div className="hub-clocks">{cities.map(([city,timeZone]) =>
    <div key={city}><small>{city}</small><strong>{now.toLocaleTimeString('en-GB',{timeZone,hour12:false})}</strong>
      {now.toLocaleDateString('en-GB',{timeZone,weekday:'short',day:'numeric',month:'short'})}</div>)}</div>;
}

export default function MissionHub({focus,toggleFocus}:{focus:boolean;toggleFocus:()=>void}) {
  const { messages, setInput, input, send, phase, voiceOn, toggleVoice, setMode, mode, pulseRef } = useJarvis();
  const box = useRef<HTMLDialogElement>(null);
  const [tab,setTab] = useState<Tab>('Commands');
  const [open,setOpen] = useState(false);
  const [query,setQuery] = useState('');
  const [tracks,setTracks] = useState(0);
  const [clientID,setClientID] = useState('');
  const [connecting,setConnecting] = useState(false);
  const [musicNotice,setMusicNotice] = useState('');
  const [draft,setDraft] = useState('');
  const [tasks,setTasks] = useState<Mission[]>([]);
  const [notes,setNotes] = useState('');
  const [notice,setNotice] = useState('');
  const [storageError,setStorageError] = useState(false);
  const pending = tasks.filter(t=>!t.done);
  const busy = phase !== 'idle';

  useEffect(() => {
    function load() {
      try {
        const data = JSON.parse(localStorage.getItem(key) || '{"tasks":[],"notes":""}');
        if (!Array.isArray(data.tasks) || typeof data.notes !== 'string' ||
          !data.tasks.every((t:Mission)=>t && typeof t.text === 'string' && typeof t.id === 'string' && typeof t.done === 'boolean')) throw Error();
        setNotes(data.notes);
        setTasks(data.tasks);
      } catch { setStorageError(true); }
    }
    load();
    function sync(e:StorageEvent) { if (e.key === key) load(); }
    function shortcut(e:KeyboardEvent) {
      if (e.ctrlKey && !e.repeat && (e.code === 'Space' || e.key === ' ')) {
        e.preventDefault();
        if (box.current?.open) box.current.close();
        else launch();
      }
    }
    window.addEventListener('storage',sync);
    window.addEventListener('keydown',shortcut);
    return () => {window.removeEventListener('storage',sync);window.removeEventListener('keydown',shortcut);};
  }, []);

  function save(next:Mission[],text:string) {
    setTasks(next);
    setNotes(text);
    try { localStorage.setItem(key,JSON.stringify({tasks:next,notes:text})); setStorageError(false); }
    catch { setStorageError(true); }
  }
  function select(next:Tab) {
    setTab(next); setQuery(''); setNotice('');
  }
  function launch() {
    select('Commands');
    setOpen(true);
    box.current?.showModal();
  }
  function stage(text:string) {
    setInput([input,text].filter(Boolean).join('\n\n'));
    box.current?.close();
    requestAnimationFrame(()=>document.getElementById('query-dock')?.focus());
  }
  function download() {
    const content = ['# Missions',...tasks.map(t=>'- ['+(t.done?'x':' ')+'] '+t.text),'','# Notes',notes].join('\n');
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([content],{type:'text/markdown;charset=utf-8'}));
    link.download='doom-workspace.md';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  const actions: {label:string;hint:string;disabled?:boolean;run:()=>void}[] = [
    {label:'Apps & Spotify',hint:connected()?'Connected':'System',run:()=>select('System')},
    {label:'Mission planner',hint:pending.length+' open',run:()=>select('Missions')},
    {label:'Local notes',hint:notes.length+' chars',run:()=>select('Notes')},
    {label:'Search conversation',hint:'This session',run:()=>select('History')},
    {label:'World clocks',hint:'6 zones',run:()=>select('Clocks')},
    {label:focus?'Restore side panels':'Focus mode',hint:focus?'Dashboard':'Hide panels',run:()=>{toggleFocus();box.current?.close();}},
    {label:'System diagnostic',hint:'Live scan',disabled:busy,run:()=>{box.current?.close();send('/status');}},
    {label:voiceOn?'Mute voice':'Enable voice',hint:'Speech',run:toggleVoice},
    ...(['TACTICAL','STANDARD','CREATIVE'] as const).map(m=>({label:m+' mode',hint:mode===m?'Active':'Switch',run:()=>setMode(m),disabled:false})),
    {label:'Export missions and notes',hint:'Markdown',run:download},
  ].filter(a=>a.label.toLowerCase().includes(query.toLowerCase().trim()));
  const history = messages.filter(m=>m.content && m.content.toLowerCase().includes(query.trim().toLowerCase())).reverse();

  return <>
    <button className="hub-launch" title="Mission Hub (Ctrl+Space)" aria-label="Mission Hub" onClick={launch}>
      <Command size={14}/><span>Mission Hub</span><kbd>Ctrl Space</kbd>{pending.length>0 && <b>{pending.length}</b>}
    </button>
    <dialog ref={box} aria-label="Mission Hub" className="mission-hub" onClose={()=>setOpen(false)}>
      {open && <>
        <div className="hub-head"><Command size={17}/> Mission Hub <button aria-label="Close hub" onClick={()=>box.current?.close()}><X size={18}/></button></div>
        <nav>{tabs.map(t=><button key={t} aria-pressed={t===tab} onClick={()=>select(t)}>{t}</button>)}</nav>
        <div className="hub-body custom-scrollbar" key={tab}>
          {(tab==='Commands'||tab==='History') && <label className="hub-field"><Search size={16}/>
            <input autoFocus placeholder={tab==='Commands'?'Find a command…':'Search current chat…'} value={query}
              onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{
                if (e.key==='Enter' && tab==='Commands' && !actions[0]?.disabled) actions[0]?.run();
              }}/></label>}
          {tab==='Commands' && <>{!actions.length && <p>No matching commands.</p>}
            {actions.map(a=><button className="hub-row" key={a.label} disabled={a.disabled} onClick={a.run}>
              {a.label}<small>{a.hint}</small><ArrowUpRight size={14}/></button>)}</>}
          {tab==='Missions' && <>
            <form className="hub-field" onSubmit={e=>{
              e.preventDefault();
              if (!draft.trim()) return;
              save([{id:crypto.randomUUID(),text:draft.trim(),done:false},...tasks],notes);
              setDraft(''); pulseRef.current++;
            }}><input autoFocus maxLength={300} placeholder="Add a mission…" value={draft} onChange={e=>setDraft(e.target.value)}/>
              <button aria-label="Add mission" disabled={!draft.trim()}><Plus size={18}/></button></form>
            <div className="hub-toolbar"><small>{tasks.length-pending.length} / {tasks.length} complete</small>
              <button disabled={busy || !pending.length} onClick={()=>stage('Plan my next steps for these tasks, in priority order:\n'+pending.map(t=>'- '+t.text).join('\n'))}>Draft AI plan ↗</button></div>
            {tasks.map(t=><div key={t.id} className="hub-row">
              <button aria-label={t.done?'Reopen mission':'Complete mission'} aria-pressed={t.done} className="hub-check" onClick={()=>save(tasks.map(x=>x.id===t.id?{...x,done:!x.done}:x),notes)}>{t.done&&<Check size={14}/>}</button>
              <span style={{textDecoration:t.done?'line-through':'none',opacity:t.done?0.55:1}}>{t.text}</span>
              <button aria-label="Remove mission" onClick={()=>save(tasks.filter(x=>x.id!==t.id),notes)}><Trash2 size={15}/></button>
            </div>)}
          </>}
          {tab==='Notes' && <>
            <textarea autoFocus aria-label="Local notes" placeholder="Ideas, snippets, or a mission brief…" value={notes} onChange={e=>save(tasks,e.target.value)}/>
            <div className="hub-toolbar"><small>{notes.trim()?notes.trim().split(/\s+/).length:0} words</small>
              <button disabled={busy||!notes.trim()} onClick={()=>stage('Summarize these notes and list the next steps:\n'+notes)}>Draft AI summary ↗</button></div>
          </>}
          {tab==='History' && <>
            <small>{history.length} matches · current session only</small>
            {history.map((m,i)=><article key={i}>
              <small>{m.role==='user'?'Operator':"DOOM'S UNIVERSE"}</small>
              <p>{m.content}</p>
              <div className="hub-toolbar">
                <button onClick={async()=>{try{await navigator.clipboard.writeText(m.content);setNotice('Copied');}catch{setNotice('Select the text to copy manually.');}}}><Copy size={13}/> Copy</button>
                <button onClick={()=>{save(tasks,[notes,m.content].filter(Boolean).join('\n\n'));setNotice('Added to notes');}}>Save to notes</button>
                <button disabled={busy} onClick={()=>stage(m.content)}>Reuse ↗</button>
              </div></article>)}
          </>}
          {tab==='Clocks' && <WorldClocks/>}
          {tab==='System' && <>
            <small>WINDOWS AND WEB</small>
            <p className="my-2">Type or speak a command in the main input. Use /chat before a command to discuss it instead.</p>
            <div className="action-examples">
              {['/apps','open calculator','open spotify','open github.com','search YouTube for galaxies','play Believer on Spotify','pause','resume','next','previous'].map(example=>
                <button key={example} disabled={busy} onClick={()=>stage(example)}>{example}</button>)}
            </div>
            <article>
              <small>LOCAL MUSIC / {tracks} TRACKS</small>
              <p>Choose songs for this tab. Type /songs, play local followed by a title, pause, resume, next or previous.</p>
              <input type="file" aria-label="Choose local songs" accept="audio/*" multiple className="w-full text-xs text-arc cursor-pointer" onChange={e=>{
                if(e.target.files?.length) setTracks(loadMusic(Array.from(e.target.files)));
                e.target.value='';
              }}/>
              {tracks>0 && <button onClick={()=>setTracks(loadMusic([]))}>Stop and unload music</button>}
            </article>
            <article>
              <small>SPOTIFY PLAYBACK</small>
              {connected()?<button className="hub-row" onClick={()=>{disconnect();setMusicNotice('Disconnected.');}}>Disconnect Spotify</button>:<>
                <p>Playback needs Premium and an active Spotify device. Without a connection, song requests open search.</p>
                <p>Register this redirect in your <a className="text-arc underline" href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">Spotify developer app</a>.</p>
                <code className="block select-all text-arc mb-2">{spotifyRedirect}</code>
                <label className="hub-field"><input placeholder="Public client ID only" aria-label="Spotify client ID" maxLength={32} value={clientID} onChange={e=>setClientID(e.target.value.trim())}/></label>
                <button disabled={connecting || !clientID} onClick={async()=>{
                  setConnecting(true);setMusicNotice('');
                  try { await connect(clientID);setMusicNotice('Connected for this tab until reload.'); }
                  catch(e) {setMusicNotice(e instanceof Error?e.message:'Connection failed');}
                  finally {setConnecting(false);}
                }}>{connecting?'Connecting...':'Connect Spotify'}</button>
              </>}
              <p role="status">{musicNotice}</p>
            </article>
          </>}
        </div>
        <footer><span role="status">{storageError?'Storage unavailable · export before leaving':notice || (tab==='Notes'||tab==='Missions'?'Saved in this browser · drafts wait for Send':'Ctrl + Space · Toggle hub    /    Esc · Close')}</span>
          <button title="Export missions and notes" aria-label="Export workspace" onClick={download}><Download size={15}/></button></footer>
      </>}
    </dialog>
  </>;
}
