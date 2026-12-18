import { spawn } from 'node:child_process';
import { join, basename } from 'node:path';
import { readdirSync, existsSync } from 'node:fs';

export const runtime = 'nodejs';
const origins = ['http://localhost:3000','http://127.0.0.1:3000'];
const windows = process.env.SystemRoot || 'C:\\Windows';
const explorer = join(windows,'explorer.exe');
const bundled: Record<string,string> = {
  calculator:'calc',notepad:'notepad',paint:'mspaint','snipping tool':'SnippingTool',
  'character map':'charmap','task manager':'taskmgr',
};
const aliases: Record<string,string> = {
  calc:'calculator',mspaint:'paint',files:'file explorer',explorer:'file explorer',
  chrome:'google chrome',edge:'microsoft edge','vs code':'visual studio code',vscode:'visual studio code',
  vlc:'vlc media player','microsoft word':'word','microsoft excel':'excel','spotify music':'spotify',
};
function catalog() {
  const apps = new Map<string,string>();
  apps.set('file explorer',explorer);
  apps.set('settings','ms-settings:');
  for(const [name,exe] of Object.entries(bundled)) {
    const path = join(windows,'System32',exe+'.exe');
    if (existsSync(path)) apps.set(name,path);
  }
  function collect(dir:string,depth=0) {
    if(depth>5) return;
    try {
      for(const entry of readdirSync(dir,{withFileTypes:true})) {
        const path=join(dir,entry.name);
        if(entry.isDirectory()) collect(path,depth+1);
        if(!entry.isFile() || !/\.lnk$/i.test(entry.name)) continue;
        const name=basename(entry.name).slice(0,-4).toLowerCase();
        if(/install|setup|reset|repair|remove|update|powershell|command prompt|terminal|registry|script|shutdown|restart|cleanup|restore|format|wizard|recovery|diskpart|log off|delete|maintenance|\bcmd\b/.test(name)) continue;
        if (!apps.has(name)) apps.set(name,path);
      }
    } catch { /* The current Windows account may lack a per-user menu. */ }
  }
  for(const root of [process.env.ProgramData,process.env.APPDATA]) {
    if(root) collect(join(root,'Microsoft','Windows','Start Menu','Programs'));
  }
  if(process.env.APPDATA) {
    const exe=join(process.env.APPDATA,'Spotify','Spotify.exe');
    if(existsSync(exe)) apps.set('spotify',exe);
  }
  return apps;
}

export async function POST(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin || !origins.includes(origin) || req.headers.get('host') !== new URL(origin).host ||
      req.headers.get('sec-fetch-site') !== 'same-origin' || req.headers.get('x-doom-action') !== 'desktop' ||
      req.headers.get('content-type') !== 'application/json') return new Response(null,{status:403});
  const body = await req.json().catch(()=>null);
  const name = body?.name;
  if (typeof name !== 'string' || !/^[\p{L}\p{N}][\p{L}\p{N} .+()_-]{0,79}$/u.test(name) || name.includes('..')) {
    return Response.json({error:'Use an application name without paths or arguments.'},{status:400});
  }
  const apps=catalog();
  const key=name.toLowerCase();
  if(key==='list') return Response.json({apps:[...apps.keys()].sort()});
  const target=Object.hasOwn(aliases,key) ? aliases[key] : key;
  const path=apps.get(target);
  if(!path) return Response.json({error:'Windows app not found. Type /apps for detected names.'},{status:404});
  try {
    // Only fixed paths and exact Start menu entries. No shell or user arguments.
    const shortcut=path.endsWith('.lnk') || path==='ms-settings:';
    await new Promise<void>((resolve,reject)=>{
      const child=spawn(shortcut?explorer:path,shortcut?[path]:[],{
        cwd:windows,stdio:'ignore',detached:true,shell:false,
        env:Object.fromEntries(Object.entries(process.env).filter(([k])=>!/TOKEN|SECRET|KEY|PASSWORD|DATABASE_URL/i.test(k))),
      });
      child.once('error',reject);
      child.once('spawn',()=>{child.unref();resolve();});
    });
    return Response.json({launched:target});
  } catch {
    return Response.json({error:'Windows denied this launch. Run start-local.cmd in your normal Windows session.'},{status:503});
  }
}
