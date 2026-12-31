import { h, icon, back, go, toast, genderMark, genderDot, genderEdge } from '../dom.js';
import { S, save } from '../store.js';
import { rosette } from '../art.js';
import { TOPICS } from '../content/people.js';
import { PROFILE_FIELDS, SOURCES, discoveryData } from '../profile-data.js';

export function narrativePreview(includeStage = true) {
 const data=discoveryData();
 return h('div',{class:'narrative-preview'},data.narratives.filter(n=>includeStage || n.key!=='stage').map(n=>h('div',{class:'block'},h('h2',{class:'block-h'},n.label),h('p',{class:n.key==='about'?'quote':'prose-s'},n.text))));
}
export function Profile() {
 const drafts=Object.fromEntries(PROFILE_FIELDS.map(([key])=>[key,S.profileDraft?.drafts?.[key] ?? S.profile[key] ?? '']));
 const sharing=Object.fromEntries(PROFILE_FIELDS.map(([key])=>[key,S.profileDraft?.sharing?.[key] ?? (S.share['profile:'+key]===true)]));
 const preferences=Object.fromEntries(TOPICS.map(([key])=>[key,S.profileDraft?.preferences?.[key] ?? S.answers[key] ?? '']));
 const status=h('p',{class:'small muted',role:'status'},'Nobody sees your changes until you save them.');
 function changed(){S.profileDraft={drafts:{...drafts},sharing:{...sharing},preferences:{...preferences}};save();status.textContent='Not saved yet. Nobody sees this draft. Save it to update your card.';}
 function commit(){
   for(const [key,, ,max] of PROFILE_FIELDS){S.profile[key]=drafts[key].trim().slice(0,max);S.share['profile:'+key]=sharing[key];}
   for(const [key] of TOPICS){
     if(preferences[key]===''){delete S.answers[key];S.share[key]=false;}
     else {S.answers[key]=preferences[key];if(!(key in S.share))S.share[key]=false;}
   }
   S.profileDraft=null;save();status.textContent='Saved. Your card shows only the parts you switched on.';toast('Introduction and requirements saved');
 }
 const fields=PROFILE_FIELDS.map(([key,label,hint,max])=>{
   const input=h(key==='stage'?'input':'textarea',{id:'profile-'+key,type:key==='stage'?'text':null,rows:key==='stage'?null:4,maxlength:max,placeholder:'Write here…'});input.value=drafts[key];
   const count=h('small',{class:'muted'},`${input.value.length}/${max}`);
   input.addEventListener('input',()=>{drafts[key]=input.value;count.textContent=`${input.value.length}/${max}`;changed();});
   const toggle=h('input',{type:'checkbox',class:'switch','aria-label':`Show ${label} on my discovery card`});toggle.checked=sharing[key];toggle.addEventListener('change',()=>{sharing[key]=toggle.checked;changed();});
   return h('div',{class:'profile-field'},h('label',{for:'profile-'+key},label),h('p',{class:'small muted'},hint),input,count,h('label',{class:'row'},h('span',{class:'row-main'},h('b',{},'Show on my discovery card'),h('small',{},'If this is off, only you can see it, even after you save.')),toggle));
 });
 return h('section',{class:'screen card-screen profile-editor'},
   h('header',{class:'top top-bar'},h('button',{class:'icon-btn','aria-label':'Back',onclick:()=>back('#me'),html:icon('back')}),h('span',{class:'top-title'},'My introduction & requirements')),
   h('div',{class:'scroll'},h('h1',{class:'profile-title'},'Let them meet your words.'),h('p',{class:'lead'},'Write your own introduction, hopes and requirements. These are separate from your private journal. Choose which parts other people can see.'),
    h('p',{class:'note-card'},'Your introduction is only what you write here. Sukoon never writes it for you, and never guesses it from your lessons.'),
    fields,
    h('div',{class:'block'},h('h2',{class:'block-h'},'What you expect'),h('p',{class:'small muted'},'You can answer these now, before you reach them in the lessons. Explore uses them to show where two people agree, and never to hide anyone. In My discovery card you choose which ones people can see.'),
      TOPICS.map(([key,label])=>{const step=SOURCES[key];const select=h('select',{id:'expect-'+key,'aria-label':label},h('option',{value:''},'Not answered yet'),(step?.opts||[]).map(([value,text])=>h('option',{value},text)));select.value=preferences[key];select.addEventListener('change',()=>{preferences[key]=select.value;changed();});return h('div',{class:'profile-field'},h('label',{for:'expect-'+key},label),select);})),
    status,h('div',{class:'stack'},h('button',{class:'btn btn-primary',onclick:commit},'Save'),h('button',{class:'btn btn-quiet',onclick:()=>{commit();go('#preview');}},'Save and see my card'),h('button',{class:'btn-link',onclick:()=>{commit();go('#card');}},'Save and choose what people see')),
    h('p',{class:'fineprint'},'Please do not write real names, addresses, phone numbers, or private things about other people.')));
}
export function ProspectPreview() {
 const data=discoveryData(), about=data.narratives.find(x=>x.key==='about'), stage=data.narratives.find(x=>x.key==='stage');
 return h('section',{class:'screen card-screen'},h('header',{class:'top top-bar'},h('button',{class:'icon-btn','aria-label':'Back',onclick:()=>back('#me'),html:icon('back')}),h('span',{class:'top-title'},'How others see you')),
   h('div',{class:'scroll'},h('p',{class:'note-card'},'This is only a preview. It shows the parts you switched on, and nothing else.'),
     h('h2',{class:'block-h'},'In the introductions list'),h('div',{class:'pc preview-mini'+genderEdge(S.profile.gender)},h('span',{class:'pc-arch',html:rosette(data.handle)}),h('span',{class:'pc-main'},h('span',{class:'pc-name-row'},h('b',{class:'pc-name'},data.handle),genderDot(S.profile.gender)),h('small',{},[data.age,data.region].filter(Boolean).join(', ')),h('span',{class:'pc-about'},about?.text||'No introduction yet.'))),
     h('h2',{class:'block-h preview-heading'},'When they open your profile'),
     h('div',{class:'cd-preview prospect-public'},h('div',{class:'p-hero'},h('span',{class:'p-arch',html:rosette(data.handle)}),h('h2',{},data.handle),genderMark(S.profile.gender),h('p',{class:'p-meta'},[data.age,data.region].filter(Boolean).join(', ')),stage&&h('p',{class:'p-stage'},stage.text)),
       narrativePreview(false),data.answers.length>0&&h('dl',{class:'cd-lines'},data.answers.map(a=>[h('dt',{},a.label),h('dd',{},a.text)])),
       !data.narratives.length&&!data.answers.length&&h('p',{class:'muted small center'},'You have not switched anything on yet, so your card is empty.'),
       h('p',{class:'small muted'},'Your photo, real name, phone number and journal are never on this card.')),
     h('div',{class:'stack'},h('button',{class:'btn btn-primary',onclick:()=>go('#profile')},'Edit my introduction'),h('button',{class:'btn btn-quiet',onclick:()=>go('#card')},'Choose what people see'))));
}
