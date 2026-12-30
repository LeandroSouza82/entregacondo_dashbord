import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

export const applicationId='br.com.entregacondo.entregacondo';
export const latestManifestPath='/downloads/android/latest.json';
export const latestDownloadPath='/downloads/android/latest.apk';
export function readApkVersion(badging){
 const found=badging.match(/^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/m);
 if(!found || found[1]!==applicationId || !/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(found[3]))throw Error('APK inválido ou não pertence ao EntregaCondo.');
 const code=Number(found[2]);if(!Number.isSafeInteger(code)||code<1||code>2100000000)throw Error('Código de versão inválido.');
 return {name:found[3],code};
}
export function releaseConfig(config,manifest,oldFiles=[]){
 const current=new URL(manifest.apk_url).pathname;
 const legacy=new Set([...oldFiles.map(f=>'/downloads/'+f),...(config.redirects||[]).map(r=>r.source)].filter(p=>/^\/downloads\/entregacondo-[0-9A-Za-z.+_-]+\.apk$/.test(p)&&p!==current));
 const redirects=(config.redirects||[]).filter(r=>r.source!==latestDownloadPath&&!/^\/downloads\/entregacondo-[0-9A-Za-z.+_-]+\.apk$/.test(r.source));
 redirects.push({source:latestDownloadPath,destination:current,permanent:false},...Array.from(legacy,p=>({source:p,destination:latestDownloadPath,permanent:false})));
 const headers=(config.headers||[]).filter(h=>h.source!==latestManifestPath&&h.source!==latestDownloadPath&&!/^\/downloads\/entregacondo-[0-9A-Za-z.+_-]+\.apk$/.test(h.source));
 headers.push({source:latestManifestPath,headers:[{key:'Cache-Control',value:'no-store, max-age=0'},{key:'Content-Type',value:'application/json; charset=utf-8'}]},
 {source:latestDownloadPath,headers:[{key:'Cache-Control',value:'no-store, max-age=0'}]},
 {source:current,headers:[{key:'Content-Type',value:'application/vnd.android.package-archive'},{key:'Content-Disposition',value:`attachment; filename="${path.posix.basename(current)}"`},{key:'Cache-Control',value:'public, max-age=86400, immutable'}]});
 return {...config,redirects,headers};
}
export function releaseIgnore(text,apkName){
 const begin='# BEGIN ENTREGA_CONDO_ANDROID_RELEASE',end='# END ENTREGA_CONDO_ANDROID_RELEASE';
 const clean=text.replace(new RegExp(begin+'[\\s\\S]*?'+end+'\\r?\\n?','g'),'').trimEnd();
 return clean+'\n\n'+begin+'\npublic/downloads/*.apk\n!public/downloads/'+apkName+'\n'+end+'\n';
}
function aaptPath(){
 const base=process.env.ANDROID_SDK_ROOT||process.env.ANDROID_HOME||(process.platform==='win32'?path.join(process.env.LOCALAPPDATA,'Android','Sdk'):path.join(os.homedir(),'Android','Sdk'));
 const tools=path.join(base,'build-tools');
 for(const version of fs.readdirSync(tools).sort((a,b)=>b.localeCompare(a,undefined,{numeric:true}))){const p=path.join(tools,version,process.platform==='win32'?'aapt.exe':'aapt');if(fs.existsSync(p))return p;}
 throw Error('Android SDK aapt não encontrado. Configure ANDROID_SDK_ROOT.');
}
export function prepareAndroidRelease({root,apk}){
 const badging=execFileSync(aaptPath(),['dump','badging',apk],{encoding:'utf8'});
 const version=readApkVersion(badging);const bytes=fs.readFileSync(apk);const sha=crypto.createHash('sha256').update(bytes).digest('hex');
 const downloads=path.join(root,'public','downloads'),manifestFile=path.join(root,'public',latestManifestPath.replace(/^\//,''));
 const name=`entregacondo-${version.name}.apk`;
 const prior=fs.existsSync(manifestFile)?JSON.parse(fs.readFileSync(manifestFile,'utf8')):null;
 if(prior&&(prior.version_code>version.code||(prior.version_code===version.code&&prior.sha256!==sha)))throw Error('Cada novo APK deve ter um versionCode maior. O pacote atual não foi alterado.');
 const manifest={schema_version:1,platform:'android',application_id:applicationId,version_name:version.name,version_code:version.code,apk_url:'https://entregacondo.com.br/downloads/'+name,sha256:sha,size_bytes:bytes.length,published_at:prior?.sha256===sha?prior.published_at:new Date().toISOString()};
 const previous=fs.existsSync(downloads)?fs.readdirSync(downloads).filter(f=>/^entregacondo-[0-9A-Za-z.+_-]+\.apk$/.test(f)):[];
 const configFile=path.join(root,'vercel.json');const config=releaseConfig(JSON.parse(fs.readFileSync(configFile,'utf8')),manifest,previous);
 const ignoreFile=path.join(root,'.vercelignore');const ignore=releaseIgnore(fs.existsSync(ignoreFile)?fs.readFileSync(ignoreFile,'utf8'):'.env*\nnode_modules\ndist\ndocs\nsupabase\nscripts/test_*\n',name);
 // O site é publicado pelo GitHub: o APK atual precisa ir junto com o projeto.
 const gitIgnoreFile=path.join(root,'.gitignore');const gitIgnore=releaseIgnore(fs.existsSync(gitIgnoreFile)?fs.readFileSync(gitIgnoreFile,'utf8'):'',name);
 fs.mkdirSync(path.dirname(manifestFile),{recursive:true});
 const target=path.join(downloads,name);if(path.resolve(apk)!==path.resolve(target))fs.copyFileSync(apk,target);
 fs.writeFileSync(configFile,JSON.stringify(config,null,2)+'\n');fs.writeFileSync(ignoreFile,ignore);fs.writeFileSync(gitIgnoreFile,gitIgnore);
 fs.writeFileSync(manifestFile+'.tmp',JSON.stringify(manifest,null,2)+'\n');fs.renameSync(manifestFile+'.tmp',manifestFile);
 return manifest;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const args=process.argv.slice(2);const flag=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];};
 const apk=flag('--apk');if(!apk)throw Error('Uso: node scripts/prepare_android_release.mjs --apk caminho.apk [--root pasta-dashboard]');
 const root=flag('--root')||path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
 console.log(JSON.stringify(prepareAndroidRelease({root:path.resolve(root),apk:path.resolve(apk)}),null,2));
}
