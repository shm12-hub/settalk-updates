'use strict';
const fs=require('node:fs'),p=require('node:path'),{spawnSync}=require('node:child_process');
const base=p.join(require('node:os').homedir(),'.settalk','personal-v3'), system=p.join(process.env.SystemRoot||'C:\\Windows','System32');
const id=process.argv[2], logFile=p.join(base,'setup.log');
function log(text){
 const line=String(text).replace(/https?:\/\/[^\s@/]+:[^\s@/]+@/gi,'https://***@').replace(/(Bearer |npm_|_authToken=)\S+/ig,'$1***');
 console.log(line);fs.appendFileSync(logFile,line+'\r\n');
}
function run(exe,args,cwd=base,interactive=false){
 const r=spawnSync(exe,args,{cwd,encoding:'utf8',stdio:interactive?'inherit':'pipe',timeout:interactive?0:300000,maxBuffer:4*1024*1024});
 if(r.error)log(r.error.message);
 if(!interactive)for(const msg of [r.stdout,r.stderr])if(msg)log(msg.trim().slice(-2000));
 log('Exit: '+(r.status??r.signal??'error'));return r.status===0;
}
function npmInstall(){
 const npm=p.join(p.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js');
 if(!fs.existsSync(npm)){log('npm-cli.js not found');return false}
 const dir=p.join(base,'tools');fs.mkdirSync(dir,{recursive:true});
 log('Installing @openai/codex via npm ...');
 return run(process.execPath,[npm,'install','--global','--prefix',dir,'--include=optional','--no-audit','--no-fund','--registry=https://registry.npmjs.org/','@openai/codex@latest']);
}
function googleInstall(){
 const dir=fs.mkdtempSync(p.join(base,'agy-'));
 try{
 log('Downloading the Google Antigravity CLI installer ...');
 if(!run(p.join(system,'curl.exe'),['-fsSL','--proto','=https','--proto-redir','=https','--retry','2','--max-time','90','https://antigravity.google/cli/install.cmd','-o','install.cmd'],dir))return false;
 const contents=fs.readFileSync(p.join(dir,'install.cmd'),'utf8');
 if(!contents.trim()||/^\s*</.test(contents)){log('Unexpected installer format');return false}
 return run(p.join(system,'cmd.exe'),['/d','/c','install.cmd'],dir,true);
 }finally{fs.rmSync(dir,{force:true,recursive:true,maxRetries:2});}
}
function verify(key){
 const dirs=process.env.PATH.split(';').filter(x=>/^[a-z]:\\/i.test(x));
 for(const dir of dirs){
 const binary=p.join(dir,key==='codex'?'codex.exe':'agy.exe');
 const js=p.join(dir,'node_modules','@openai','codex','bin','codex.js');
 if(fs.existsSync(binary))return run(binary,['--version']);
 if(key==='codex'&&fs.existsSync(js))return run(process.execPath,[js,'--version']);
 }log('Executable not found');return false;
}
function main(key){
 if(!['codex','agy'].includes(key))throw Error('Unknown package');
 log(new Date().toISOString()+'  SetTalk / '+key+' / Node '+process.version);
 try{if(key==='codex')npmInstall();else googleInstall();}catch(e){log(e.message)}
 if(verify(key))return true;
 const wg=p.join(process.env.LOCALAPPDATA,'Microsoft','WindowsApps','winget.exe');
 if(fs.existsSync(wg)){
 log('Trying WinGet ...');
 run(wg,['install','--exact','--source','winget','--id',key==='codex'?'OpenAI.Codex':'Google.AntigravityCLI'],base,true);
 return verify(key);
 }return false;
}
if(require.main===module){
 let ok=false;
 try{ok=main(id)}catch(e){log(e.message)}
 log(ok?'Version check passed.':'Setup failed. See '+logFile);
 if(!ok){process.exitCode=1;if(process.stdin.isTTY){console.log('Press Enter to close.');process.stdin.once('data',()=>process.stdin.pause());}}
}
module.exports={main,verify};
