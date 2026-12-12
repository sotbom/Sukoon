import { h, sheet } from '../dom.js';
import { rosette } from '../art.js';
import { PEOPLE } from '../content/people.js';
import { ADJECTIVES, ELEMENTS, splitHandle, makeHandle, suggestHandle } from '../content/names.js';
import { numberedName, signedIn } from '../server.js';
export function chooseName(current, onChoose) {
  let choice = splitHandle(current);
  const reserved = PEOPLE.map(p => p.handle);
  sheet(close => {
    const art = h('span', { class: 'p-arch' });
    const name = h('h2', { class: 'name-preview', 'aria-live': 'polite' });
    const warning = h('p', { class: 'small muted', role: 'status' });
    const selects = {};
    const use = h('button', { class: 'btn btn-primary', onclick: async () => {
      const next=makeHandle(choice.adjective,choice.element); if(reserved.includes(next))return;
      // A name someone already has is kept, with a number (D-79, 0.9.6): "Quiet River 2". Each shown name stays unique.
      let given=next;
      if (signedIn() && next !== current) {
        if (numbered && numbered.from===next) given=numbered.name;
        else { use.disabled=true; const n=await numberedName(next).catch(()=>null); use.disabled=false;
          if (n && n!==next) { numbered={ from: next, name: n }; warning.textContent=`Someone here already uses ${next}, so you will be shown as ${n}. Press again to use it, or try another.`; return; } }
      }
      onChoose(given); close(); } }, 'Use this name');
    let numbered=null;
    function paint() { const next=makeHandle(choice.adjective,choice.element);name.textContent=next;art.innerHTML=rosette(next);use.disabled=reserved.includes(next);warning.textContent=use.disabled?'A sample prospect already uses this combination. Try another.':'A chosen pseudonym. Your real name stays out of discovery.'; }
    function column(label, key, words) {
      const search=h('input',{type:'search',placeholder:`Search ${label.toLowerCase()}`, 'aria-label':`Search ${label.toLowerCase()}`});
      const list=h('select',{size:6,'aria-label':label,class:'name-list'});selects[key]=list;
      function fill(){const query=search.value.toLowerCase();const visible=words.filter(x=>x.toLowerCase().includes(query));list.replaceChildren(...visible.map(x=>h('option',{value:x},x)));list.value=choice[key];}
      search.addEventListener('input',fill);list.addEventListener('change',()=>{if(list.value){choice[key]=list.value;paint();}});fill();
      return h('div',{class:'name-column'},h('label',{},label),search,list);
    }
    const cols=h('div',{class:'name-columns'},column('Adjectives','adjective',ADJECTIVES),column('Elements','element',ELEMENTS));
    paint();
    return h('div',{class:'sheet-body name-picker'},h('div',{class:'name-heading'},art,name),h('p',{class:'small muted'},`${ADJECTIVES.length} adjectives × ${ELEMENTS.length} elements. Pick one of each.`),cols,warning,
      h('button',{class:'btn-link',onclick:()=>{choice=splitHandle(suggestHandle(reserved));for(const input of cols.querySelectorAll('input')){input.value='';input.dispatchEvent(new Event('input'));}selects.adjective.value=choice.adjective;selects.element.value=choice.element;paint();}},'Surprise me'),use,
      h('button',{class:'btn btn-quiet',onclick:close},'Cancel'));
  },{title:'A name that feels like you'});
}
