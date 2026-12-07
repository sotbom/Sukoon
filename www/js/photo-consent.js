// Prototype state machine only. All assets are packaged locally, not access-controlled.
import { S, save } from './store.js';
import { photoById } from './content/photos.js';
export function photoStatus(id) { return S.photoReveals[id] || { mine:false, peer:'pending', photoId:'' }; }
export function canRevealPhoto(id) { const st=photoStatus(id);return S.people[id]==='mutual' && !!photoById(S.profile.photoId) && st.photoId===S.profile.photoId && st.mine===true && st.peer==='accepted'; }
export function requestPhotoReveal(id) {
  if(S.people[id]!=='mutual' || !photoById(S.profile.photoId)) return false;
  S.photoReveals[id]={mine:true,peer:'pending',photoId:S.profile.photoId,at:Date.now()};save();return true;
}
export function simulatePhotoReply(id, response) {
  if(S.people[id]!=='mutual' || !['accepted','declined','withdrawn'].includes(response))return false;
  const st=S.photoReveals[id]; if(!st || !st.mine || st.photoId!==S.profile.photoId)return false;
  st.peer=response;if(response!=='accepted')st.mine=false;save();return true;
}
export function revokePhotoReveal(id) { delete S.photoReveals[id];save(); }
export function selectDemoPhoto(id) {
  if(id!=='' && !photoById(id))return false;
  if(S.profile.photoId!==id){S.profile.photoId=id;S.photoReveals={};save();}return true;
}
