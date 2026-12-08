import test from 'node:test';
import assert from 'node:assert/strict';
const values=new Map();
globalThis.localStorage={getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
localStorage.setItem('sukoon.state.v1',JSON.stringify({onboarded:true,profile:{handle:'Quiet Jasmine',gender:'man'},journal:[{text:'private story'}],answers:{living:'own'},share:{living:true}}));
const {S,resetAll}=await import('../www/js/store.js');
const {ADJECTIVES,ELEMENTS,makeHandle,suggestHandle}=await import('../www/js/content/names.js');
const {discoveryData}=await import('../www/js/profile-data.js');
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
