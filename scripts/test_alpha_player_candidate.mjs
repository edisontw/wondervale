#!/usr/bin/env node
// Build an isolated candidate package, serve only its site, and run the genuine E01→E11 Alpha journey.
// Usage: node scripts/test_alpha_player_candidate.mjs --source-ref <commit> --output <new-directory-outside-checkout>

import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {mkdtemp, realpath, readFile, stat} from 'node:fs/promises';
import {extname, join, resolve, sep} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';

const ROOT=resolve(fileURLToPath(new URL('..',import.meta.url)));
const BUILDER=join(ROOT,'scripts/stage_alpha_player_candidate.py');
const JOURNEY=join(ROOT,'tests/season1-alpha-continuous-browser.mjs');

function argumentsFrom(argv){
  const options={sourceRef:'HEAD',output:null,width:'568',height:'320'};
  for(let index=0;index<argv.length;index++){
    const name=argv[index];
    if(!['--source-ref','--output','--width','--height'].includes(name))
      throw new Error(`Unknown argument: ${name}`);
    const value=argv[++index];
    if(!value||value.startsWith('--'))throw new Error(`${name} requires a value`);
    options[{ '--source-ref':'sourceRef','--output':'output','--width':'width','--height':'height' }[name]]=value;
  }
  if(!options.output)throw new Error('Usage: node scripts/test_alpha_player_candidate.mjs --source-ref <commit> --output <new-outside-directory>');
  for(const dimension of ['width','height']){
    if(!/^\d+$/.test(options[dimension])||Number(options[dimension])<1)
      throw new Error(`Invalid --${dimension}: ${options[dimension]}`);
  }
  return options;
}

function startServer(server){
  return new Promise((resolveListen,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',()=>{
      server.removeListener('error',reject);
      const address=server.address();
      resolveListen(`http://127.0.0.1:${address.port}`);
    });
  });
}

function closeServer(server){
  return new Promise((resolveClose,reject)=>server.close(error=>error?reject(error):resolveClose()));
}

function sendNotFound(response){
  response.writeHead(404,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
  response.end('Not found\n');
}

function contentType(path){
  return ({
    '.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
    '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8',
    '.json':'application/json; charset=utf-8','.webmanifest':'application/manifest+json',
    '.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png',
    '.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2'
  })[extname(path).toLowerCase()]||'application/octet-stream';
}

async function candidateServer(sitePath){
  const root=await realpath(sitePath);
  const insideRoot=path=>path===root||path.startsWith(root+sep);
  return createServer(async(request,response)=>{
    if(request.method!=='GET'&&request.method!=='HEAD'){
      response.writeHead(405,{'Allow':'GET, HEAD'});response.end();return;
    }
    let pathname;
    try{pathname=decodeURIComponent(new URL(request.url,'http://127.0.0.1').pathname);}
    catch{sendNotFound(response);return;}
    if(pathname.includes('\\')||pathname.split('/').includes('..')){sendNotFound(response);return;}
    let file=resolve(root,`.${pathname}`);
    if(!insideRoot(file)){sendNotFound(response);return;}
    try{
      file=await realpath(file);
      if(!insideRoot(file)){sendNotFound(response);return;}
      if((await stat(file)).isDirectory())file=await realpath(join(file,'index.html'));
      if(!insideRoot(file)||(await stat(file)).isDirectory()){sendNotFound(response);return;}
      const info=await stat(file);
      if(!info.isFile()){sendNotFound(response);return;}
      response.writeHead(200,{
        'Content-Type':contentType(file),'Content-Length':info.size,
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
      });
      response.end(request.method==='HEAD'?undefined:await readFile(file));
    }catch{sendNotFound(response);}
  });
}

function sentinelServer(){
  return createServer((request,response)=>{
    if(request.method==='GET'&&new URL(request.url,'http://127.0.0.1').pathname==='/'){
      const body='<!doctype html><html><head><title>Isolated test origin</title></head><body>Storage isolation sentinel.</body></html>\n';
      response.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':Buffer.byteLength(body)});
      response.end(body);return;
    }
    sendNotFound(response);
  });
}

async function runNode(testFile,cwd,env){
  await new Promise((resolveExit,reject)=>{
    const child=spawn(process.execPath,[testFile],{cwd,env,stdio:'inherit'});
    child.once('error',reject);
    child.once('exit',(code,signal)=>{
      if(signal)reject(new Error(`Browser journey terminated by ${signal}`));
      else if(code!==0)reject(new Error(`Browser journey exited with status ${code}`));
      else resolveExit();
    });
  });
}

let stagedServer,isolatedServer;
try{
  const options=argumentsFrom(process.argv.slice(2));
  const output=resolve(options.output);
  const build=spawnSync('python3',[BUILDER,'--source-ref',options.sourceRef,'--output',output],{
    cwd:ROOT,stdio:'inherit'
  });
  if(build.error)throw build.error;
  if(build.status!==0)throw new Error(`Candidate staging exited with status ${build.status}`);

  const outputRoot=await realpath(output),site=join(outputRoot,'site');
  assert.equal(await realpath(site),resolve(site),'candidate site is not a symlink target');
  const manifest=await readFile(join(outputRoot,'MANIFEST.sha256'));
  const manifestSha256=createHash('sha256').update(manifest).digest('hex');
  stagedServer=await candidateServer(site);
  isolatedServer=sentinelServer();
  const [stagedOrigin,otherOrigin]=await Promise.all([
    startServer(stagedServer),startServer(isolatedServer)
  ]);
  const runDirectory=await mkdtemp(join(tmpdir(),'wondervale-alpha-player-browser-results-'));
  const env={
    ...process.env,
    WONDERVALE_ALPHA_PLAYER_PACKAGE:'1',
    WONDERVALE_ALPHA_TEST_URL:stagedOrigin,
    WONDERVALE_OTHER_ORIGIN:otherOrigin,
    WONDERVALE_ALPHA_WIDTH:options.width,
    WONDERVALE_ALPHA_HEIGHT:options.height
  };
  console.log(`Candidate output: ${outputRoot}`);
  console.log(`Manifest SHA-256: ${manifestSha256}`);
  console.log(`Browser package origin: ${stagedOrigin} (serves only ${site})`);
  console.log(`Storage sentinel origin: ${otherOrigin}`);
  console.log(`Journey artifacts: ${runDirectory} (preserved)`);
  await runNode(JOURNEY,runDirectory,env);
}catch(error){
  console.error(error?.stack||error);
  process.exitCode=1;
}finally{
  if(stagedServer?.listening)await closeServer(stagedServer);
  if(isolatedServer?.listening)await closeServer(isolatedServer);
}
