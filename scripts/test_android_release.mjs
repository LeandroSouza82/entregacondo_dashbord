import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import crypto from 'node:crypto';import {conferirApkPublicado} from './conferir_apk_publicado.mjs';
import {readApkVersion,releaseConfig,releaseIgnore} from './prepare_android_release.mjs';
const metadata={apk_url:'https://entregacondo.com.br/downloads/entregacondo-0.1.34.apk'};
test('release metadata is extracted from the actual application package',()=>{
 assert.deepEqual(readApkVersion("package: name='br.com.entregacondo.entregacondo' versionCode='36' versionName='0.1.34'"),{name:'0.1.34',code:36});
 for(const invalid of ["package: name='another.app' versionCode='36' versionName='0.1.34'","package: name='br.com.entregacondo.entregacondo' versionCode='0' versionName='0.1.34'"]){assert.throws(()=>readApkVersion(invalid));}
});
test('stable download always targets the current APK and old links keep working',()=>{
 const base={rewrites:[{source:'/',destination:'/site/index.html'}],redirects:[{source:'/login',destination:'https://dashboard.entregacondo.com.br/#/login',permanent:false}]};
 const result=releaseConfig(base,metadata,['entregacondo-0.1.33.apk','entregacondo-0.1.34.apk']);
 assert.deepEqual(result.rewrites,base.rewrites);assert.ok(result.redirects.some(r=>r.source==='/login'));
 assert.equal(result.redirects.find(r=>r.source==='/downloads/android/latest.apk').destination,'/downloads/entregacondo-0.1.34.apk');
 assert.equal(result.redirects.find(r=>r.source==='/downloads/entregacondo-0.1.33.apk').destination,'/downloads/android/latest.apk');
 assert.equal(result.redirects.some(r=>r.source==='/downloads/entregacondo-0.1.34.apk'),false);
 assert.equal(result.headers.find(h=>h.source==='/downloads/android/latest.json').headers.find(h=>h.key==='Cache-Control').value,'no-store, max-age=0');
});
test('upload ignores old APKs without deleting them or losing environment exclusions',()=>{
 const first=releaseIgnore('.env*\nnode_modules\n','entregacondo-0.1.34.apk');const second=releaseIgnore(first,'entregacondo-0.1.35.apk');
 assert.ok(second.includes('.env*'));assert.ok(second.includes('public/downloads/*.apk'));assert.ok(second.includes('!public/downloads/entregacondo-0.1.35.apk'));assert.equal(second.includes('!public/downloads/entregacondo-0.1.34.apk'),false);
});
test('the site is never published without the announced APK',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'apk-'));const down=path.join(root,'downloads');fs.mkdirSync(path.join(down,'android'),{recursive:true});
 const bytes=Buffer.from('apk');const manifest={apk_url:'https://entregacondo.com.br/downloads/entregacondo-9.9.9.apk',size_bytes:3,sha256:crypto.createHash('sha256').update(bytes).digest('hex')};
 fs.writeFileSync(path.join(down,'android/latest.json'),JSON.stringify(manifest));
 assert.throws(()=>conferirApkPublicado(root),/não está/);
 fs.writeFileSync(path.join(down,'entregacondo-9.9.9.apk'),'xyz');assert.throws(()=>conferirApkPublicado(root),/diferente/);
 fs.writeFileSync(path.join(down,'entregacondo-9.9.9.apk'),bytes);assert.equal(conferirApkPublicado(root),'entregacondo-9.9.9.apk');
 fs.rmSync(root,{recursive:true});
});
