import test from 'node:test';
import assert from 'node:assert/strict';
const values=new Map();
globalThis.localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
localStorage.setItem('sukoon.state.v1',JSON.stringify({onboarded:true,profile:{handle:'Quiet Jasmine',gender:'man'},journal:[{text:'private story'}],answers:{living:'own'},share:{living:true}}));
const {S,resetAll}=await import('../www/js/store.js');
const {ADJECTIVES,ELEMENTS,makeHandle,suggestHandle}=await import('../www/js/content/names.js');
const {discoveryData}=await import('../www/js/profile-data.js');
const {requestPhotoReveal,simulatePhotoReply,revokePhotoReveal,selectDemoPhoto,canRevealPhoto}=await import('../www/js/photo-consent.js');
test('v0.1 migration keeps existing data and adds new profile defaults',()=>{
 assert.equal(S.profile.handle,'Quiet Jasmine');assert.equal(S.profile.about,'');assert.equal(S.journal[0].text,'private story');assert.deepEqual(S.photoReveals,{});
});
test('two-part name catalog supports requested combinations without duplicates',()=>{
 assert.equal(makeHandle('Quiet','Jasmine'),'Quiet Jasmine');assert.equal(makeHandle('Still','Kinnow'),'Still Kinnow');assert.equal(new Set(ADJECTIVES).size,ADJECTIVES.length);assert.equal(new Set(ELEMENTS).size,ELEMENTS.length);assert.ok(ADJECTIVES.length*ELEMENTS.length>=6000);assert.throws(()=>makeHandle('<script>','Jasmine'));for(let i=0;i<100;i++)assert.notEqual(suggestHandle(['Quiet Jasmine']),'Quiet Jasmine');
});
test('discovery projection includes only approved fields, never journal or photos',()=>{
 S.profile.about='Private introduction';S.profile.essentials='Shared requirements';S.profile.photoId='man-1';S.share['profile:essentials']=true;
 let d=discoveryData();assert.ok(!JSON.stringify(d).includes('Private introduction'));assert.ok(!JSON.stringify(d).includes('private story'));assert.ok(!JSON.stringify(d).includes('man-1'));assert.equal(d.narratives[0].text,'Shared requirements');
 S.share['profile:about']=true;assert.ok(discoveryData().narratives.some(x=>x.text==='Private introduction'));S.share['profile:about']=false;assert.ok(!discoveryData().narratives.some(x=>x.key==='about'));
});
test('one-sided interest cannot request or reveal photos',()=>{resetAll();selectDemoPhoto('man-1');S.people.w1='sent';assert.equal(requestPhotoReveal('w1'),false);assert.equal(canRevealPhoto('w1'),false);assert.equal(simulatePhotoReply('w1','accepted'),false);});
test('mutual interest and own permission alone still keep both faces hidden',()=>{S.people.w1='mutual';assert.equal(canRevealPhoto('w1'),false);assert.equal(requestPhotoReveal('w1'),true);assert.equal(canRevealPhoto('w1'),false);});
test('agreement is per introduction and revoke clears access',()=>{assert.equal(simulatePhotoReply('w1','accepted'),true);assert.equal(canRevealPhoto('w1'),true);S.people.w2='mutual';assert.equal(canRevealPhoto('w2'),false);revokePhotoReveal('w1');assert.equal(canRevealPhoto('w1'),false);});
test('decline, re-request and peer withdrawal need fresh consent',()=>{requestPhotoReveal('w1');simulatePhotoReply('w1','declined');assert.equal(canRevealPhoto('w1'),false);assert.equal(simulatePhotoReply('w1','accepted'),false);requestPhotoReveal('w1');simulatePhotoReply('w1','accepted');simulatePhotoReply('w1','withdrawn');assert.equal(canRevealPhoto('w1'),false);assert.equal(simulatePhotoReply('w1','accepted'),false);});
test('photo replacement invalidates all prior grants',()=>{requestPhotoReveal('w1');simulatePhotoReply('w1','accepted');selectDemoPhoto('man-2');assert.equal(canRevealPhoto('w1'),false);assert.deepEqual(S.photoReveals,{});assert.equal(selectDemoPhoto('arbitrary-url'),false);});
test('ending an introduction or removing own photo hides faces',()=>{requestPhotoReveal('w1');simulatePhotoReply('w1','accepted');S.people.w1='ended';assert.equal(canRevealPhoto('w1'),false);S.people.w1='mutual';selectDemoPhoto('');assert.equal(requestPhotoReveal('w1'),false);assert.equal(canRevealPhoto('w1'),false);});
