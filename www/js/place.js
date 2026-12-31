// Where the person was last on the path (D-123): the lesson they opened, or the lantern they tapped.
// The path and the page of a light come back to this place, not to the newest lesson.
// Kept only while the app is open: after a restart the path opens at the newest lesson again.
let at = null;   // { lesson: id } or { light: id }
export const place = () => at;
export const atLesson = (id) => { at = { lesson: id }; };
export const atLight = (id) => { at = { light: id }; };
// After finishing a new lesson the next one is the right place, so nothing is remembered.
export const noPlace = () => { at = null; };
