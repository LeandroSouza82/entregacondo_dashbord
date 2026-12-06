import test from 'node:test';import assert from 'node:assert/strict';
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
