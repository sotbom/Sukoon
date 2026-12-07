import { h, icon, back, go, refresh, confirmSheet, toast } from '../dom.js';
import { S } from '../store.js';
import { DEMO_PHOTOS, photoById, photoForPerson } from '../content/photos.js';
import { photoStatus, canRevealPhoto, requestPhotoReveal, simulatePhotoReply, revokePhotoReveal, selectDemoPhoto } from '../photo-consent.js';
export function Photos() {
  const selected=photoById(S.profile.photoId);
  return h('section',{class:'screen card-screen'},h('header',{class:'top top-bar'},h('button',{class:'icon-btn','aria-label':'Back',onclick:()=>back('#me'),html:icon('back')}),h('span',{class:'top-title'},'My demo photo')),
    h('div',{class:'scroll'},h('h1',{class:'profile-title'},'A face, when you both choose.'),h('p',{class:'lead'},'Choose a sample portrait to try the reveal experience. These are illustrative stock photos, not real members or your identity.'),
      h('p',{class:'note-card'},'Never shown on your discovery card. Changing or removing this photo resets all photo permissions.'),
      h('div',{class:'photo-grid'},DEMO_PHOTOS.map(photo=>h('button',{class:'photo-choice'+(photo.id===selected?.id?' picked':''),'aria-label':photo.label,'aria-pressed':photo.id===selected?.id,onclick:async()=>{
        if(photo.id===selected?.id)return;
        if(Object.keys(S.photoReveals).length && !await confirmSheet({title:'Change your demo photo?',body:'All photo permissions will reset. Both sides must agree again for each introduction.',yes:'Change and reset permissions'}))return;
        selectDemoPhoto(photo.id);toast('Demo photo selected. It stays off your discovery card.');refresh();
      }},h('img',{src:photo.src,alt:photo.label,width:128,height:128}),h('span',{},photo.label)))),
      selected && h('button',{class:'btn btn-quiet',onclick:async()=>{if(await confirmSheet({title:'Remove this photo?',body:'Photo access for every introduction will be reset.',yes:'Remove photo'})){selectDemoPhoto('');refresh();}}},'Remove my demo photo'),
      h('p',{class:'fineprint'},'Prototype only · local, unencrypted storage · photos from Random User Generator. Do not upload personal photographs; uploads are not enabled.')));
}
export function photoRevealCard(person) {
  const id=person.id, st=photoStatus(id), open=canRevealPhoto(id), mine=photoById(S.profile.photoId);
  const block=h('div',{class:'mu-card photo-reveal'},h('h2',{},'Reveal faces, together'),h('span',{class:'pill'},'Fictional introduction · demo controls'),
    h('p',{class:'muted'},'A separate choice for this introduction. Mutual interest alone never reveals a face.'));
  if(open) {
    const theirs=photoForPerson(person);
    block.append(h('div',{class:'reveal-pair'},h('figure',{},h('img',{src:mine.src,alt:'Your selected demo portrait',width:128,height:128}),h('figcaption',{},'Your demo photo')),h('figure',{},h('img',{src:theirs.src,alt:`Demo portrait for ${person.handle}`,width:128,height:128}),h('figcaption',{},person.handle))),h('p',{class:'small muted'},'Both demo permissions are on. These photos illustrate fictional profiles and do not identify real members.'));
  } else {
    block.append(h('div',{class:'photo-locked'},h('span',{html:icon('lock',26)}),h('b',{},'Both faces stay private'),h('p',{class:'small muted'},!mine?'Choose a demo photo first.':st.peer==='declined'?'The sample prospect declined. Nothing was revealed.':st.peer==='withdrawn'?'The sample prospect withdrew permission. Both faces are hidden again.':st.mine?'You agreed. Waiting for the other person’s permission.':'Neither face is shown until you both agree.')));
  }
  if(!mine) block.append(h('button',{class:'btn btn-primary',onclick:()=>go('#photos')},'Choose my demo photo'));
  else if(!st.mine) block.append(h('button',{class:'btn btn-primary',onclick:async()=>{
    if(await confirmSheet({title:`Reveal with ${person.handle}?`,body:'You agree to show your selected demo photo to this prospect only, once they also agree. You may withdraw later, but copies already seen cannot be erased.',yes:'Agree and request reveal'})) {requestPhotoReveal(id);refresh();}
  }},'Agree and request reveal'));
  if(st.mine) block.append(h('button',{class:'btn btn-quiet',onclick:async()=>{if(await confirmSheet({title:'Withdraw photo permission?',body:'Both faces will be hidden here. This cannot erase screenshots or copies someone already saw.',yes:'Withdraw permission'})){revokePhotoReveal(id);refresh();}}},'Withdraw my photo permission'));
  if(st.mine) block.append(h('details',{class:'demo-reply'},h('summary',{},'Prototype: simulate their response'),h('p',{class:'small muted'},'No other person is connected. Choose a sample response to test the flow.'),h('div',{class:'stack'},
    ... (open ? [['withdrawn','Simulate their withdrawal']] : [['accepted','Simulate their agreement'],['declined','Simulate their decline']]).map(([value,label])=>h('button',{class:'btn btn-quiet',onclick:()=>{simulatePhotoReply(id,value);refresh();}},label)))));
  block.append(h('p',{class:'fineprint'},'This is a UI simulation. Bundled images can be inspected outside the interface; real photo access needs server-side permissions.'));
  return block;
}
