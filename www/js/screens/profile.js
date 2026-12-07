import { h, icon, back, go, toast } from '../dom.js';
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
 const status=h('p',{class:'small muted',role:'status'},'Your changes stay on this device. Nothing is published online.');
 function changed(){S.profileDraft={drafts:{...drafts},sharing:{...sharing},preferences:{...preferences}};save();status.textContent='Draft kept privately. Save to update your introduction and sharing choices.';}
 function commit(){
   for(const [key,, ,max] of PROFILE_FIELDS){S.profile[key]=drafts[key].trim().slice(0,max);S.share['profile:'+key]=sharing[key];}
   for(const [key] of TOPICS){
     if(preferences[key]===''){delete S.answers[key];S.share[key]=false;}
     else {S.answers[key]=preferences[key];if(!(key in S.share))S.share[key]=false;}
   }
   S.profileDraft=null;save();status.textContent='Saved on this device. Preview shows only fields you switched on.';toast('Introduction and requirements saved');
 }
 const fields=PROFILE_FIELDS.map(([key,label,hint,max])=>{
   const input=h(key==='stage'?'input':'textarea',{id:'profile-'+key,type:key==='stage'?'text':null,rows:key==='stage'?null:4,maxlength:max,placeholder:hint});input.value=drafts[key];
   const count=h('small',{class:'muted'},`${input.value.length}/${max}`);
   input.addEventListener('input',()=>{drafts[key]=input.value;count.textContent=`${input.value.length}/${max}`;changed();});
   const toggle=h('input',{type:'checkbox',class:'switch','aria-label':`Show ${label} on my discovery card`});toggle.checked=sharing[key];toggle.addEventListener('change',()=>{sharing[key]=toggle.checked;changed();});
   return h('div',{class:'profile-field'},h('label',{for:'profile-'+key},label),h('p',{class:'small muted'},hint),input,count,h('label',{class:'row'},h('span',{class:'row-main'},h('b',{},'Show on my discovery card'),h('small',{},'Off means private, even after saving.')),toggle));
 });
 return h('section',{class:'screen card-screen profile-editor'},
   h('header',{class:'top top-bar'},h('button',{class:'icon-btn','aria-label':'Back',onclick:()=>back('#me'),html:icon('back')}),h('span',{class:'top-title'},'My introduction & requirements')),
   h('div',{class:'scroll'},h('h1',{class:'profile-title'},'Let them meet your words.'),h('p',{class:'lead'},'Write your own introduction, hopes and requirements. These are separate from your private journal. Choose each field you would like a prospect to see.'),
    h('p',{class:'note-card'},'The introductions in Explore are written fictional samples. Yours comes from what you write here—not an AI summary or a guess from your lessons.'),
    fields,
    h('div',{class:'block'},h('h2',{class:'block-h'},'Practical expectations'),h('p',{class:'small muted'},'You can answer these now, without completing lessons. They update the same preferences used for comparisons. Visibility is controlled separately in My discovery card. Text requirements above are for discussion, not automatic filters.'),
      TOPICS.map(([key,label])=>{const step=SOURCES[key];const select=h('select',{id:'expect-'+key,'aria-label':label},h('option',{value:''},'Not answered / discuss later'),(step?.opts||[]).map(([value,text])=>h('option',{value},text)));select.value=preferences[key];select.addEventListener('change',()=>{preferences[key]=select.value;changed();});return h('div',{class:'profile-field'},h('label',{for:'expect-'+key},label),select);})),
    status,h('div',{class:'stack'},h('button',{class:'btn btn-primary',onclick:commit},'Save introduction & requirements'),h('button',{class:'btn btn-quiet',onclick:()=>{commit();go('#preview');}},'Save & preview as a prospect'),h('button',{class:'btn-link',onclick:()=>{commit();go('#card');}},'Save & manage shared preferences')),
    h('p',{class:'fineprint'},'Avoid names, exact addresses, contact details or private information about others. This prototype stores text locally without encryption.')));
}
export function ProspectPreview() {
 const data=discoveryData(), about=data.narratives.find(x=>x.key==='about'), stage=data.narratives.find(x=>x.key==='stage');
 return h('section',{class:'screen card-screen'},h('header',{class:'top top-bar'},h('button',{class:'icon-btn','aria-label':'Back',onclick:()=>back('#me'),html:icon('back')}),h('span',{class:'top-title'},'As a prospect sees you')),
   h('div',{class:'scroll'},h('p',{class:'note-card'},'Preview only. Nobody else is connected. Only the fields you chose to show appear below.'),
     h('h2',{class:'block-h'},'In the introductions list'),h('div',{class:'pc preview-mini'},h('span',{class:'pc-arch',html:rosette(data.handle)}),h('span',{class:'pc-main'},h('b',{class:'pc-name'},data.handle),h('small',{},[data.age,data.region].filter(Boolean).join(', ')),h('span',{class:'pc-about'},about?.text||'No public introduction yet.'))),
     h('h2',{class:'block-h preview-heading'},'When they open your profile'),
     h('div',{class:'cd-preview prospect-public'},h('div',{class:'p-hero'},h('span',{class:'p-arch',html:rosette(data.handle)}),h('h2',{},data.handle),h('p',{class:'p-meta'},[data.age,data.region].filter(Boolean).join(', ')),stage&&h('p',{class:'p-stage'},stage.text)),
       narrativePreview(false),data.answers.length>0&&h('dl',{class:'cd-lines'},data.answers.map(a=>[h('dt',{},a.label),h('dd',{},a.text)])),
       !data.narratives.length&&!data.answers.length&&h('p',{class:'muted small center'},'You have not chosen any introduction or preferences to show yet.'),
       h('p',{class:'small muted'},'Photo, real name, contacts and journal are not on this card.')),
     h('div',{class:'stack'},h('button',{class:'btn btn-primary',onclick:()=>go('#profile')},'Edit my introduction'),h('button',{class:'btn btn-quiet',onclick:()=>go('#card')},'Manage shared preferences'))));
}
