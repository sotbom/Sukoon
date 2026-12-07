import { S } from './store.js';
import { LIGHTS, scaleSay } from './content/journey.js';
import { TOPICS, optionLabel } from './content/people.js';
export const PROFILE_FIELDS = [
 ['stage','A little context','Your work, studies or daily life, in a few words.',120],
 ['about','In my words','Introduce yourself: what you enjoy, what matters to you, and what kind of connection you hope for.',700],
 ['hopes','The life I hope for','Describe the home, companionship and everyday life you would like to build.',700],
 ['essentials','What matters most to me','Requirements you need to discuss early. Explain what is essential and why, without naming or judging other people.',700],
 ['flexible','Where I am flexible','Preferences you are happy to discuss or compromise on.',500],
];
export const SOURCES = {};
for(const l of LIGHTS)for(const lesson of l.lessons)for(const step of lesson.steps)if(step.save)SOURCES[step.save]=step;
export const DISCOVERY_KEYS = [['family_now','Family'],['occupation','These days'],['education','Studies'],['marital','Married before'],...TOPICS,['languages','Languages'],['topics','Favourite topics'],['qualities','Qualities I hope for'],['pace','When I am upset'],['social','Weekends']];
export function answerLabel(key) {
 const value=S.answers[key], step=SOURCES[key];
 if(value==null || value==='' || (Array.isArray(value)&&!value.length))return '';
 if(step?.t==='scale')return scaleSay(step,value);
 return Array.isArray(value)?value.map(v=>optionLabel(key,v)).join(', '):optionLabel(key,value);
}
// The raw choices behind the card's wording, so two people's answers can be set side by side (0.7).
// Only the ones the person has switched on, and only these keys.
export const PREF_KEYS = [...TOPICS.map(([k]) => k), 'pace', 'social', 'languages', 'topics', 'family_now'];
// One allowlisted projection, reused in the card and the full prospect preview.
// No private journal, photographs, raw profile object or hidden narrative is returned.
export function discoveryData() {
 return {
  handle:S.profile.handle,age:S.profile.age,region:S.profile.region,
  narratives:PROFILE_FIELDS.filter(([key])=>S.share['profile:'+key]===true && S.profile[key]?.trim()).map(([key,label])=>({key,label,text:S.profile[key]})),
  answers:DISCOVERY_KEYS.filter(([key])=>S.share[key]===true && answerLabel(key)).map(([key,label])=>({key,label,text:answerLabel(key)})),
  prefs:Object.fromEntries(PREF_KEYS.filter(key=>S.share[key]===true && S.answers[key]!=null && S.answers[key]!=='' && !(Array.isArray(S.answers[key])&&!S.answers[key].length)).map(key=>[key,S.answers[key]])),
 };
}
