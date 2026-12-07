// Illustrative stock portraits from Random User Generator. These people are NOT members.
export const DEMO_PHOTOS = [
  ...[1,2,3,4].map(n => ({ id: `woman-${n}`, src: `./img/portraits/woman-${n}.jpg`, label: `Sample portrait ${n}` })),
  ...[1,2,3,4].map(n => ({ id: `man-${n}`, src: `./img/portraits/man-${n}.jpg`, label: `Sample portrait ${n+4}` })),
];
export const photoById = id => DEMO_PHOTOS.find(p => p.id === id);
export const photoForPerson = person => photoById(`${person.g === 'woman' ? 'woman' : 'man'}-${((Number(person.id.slice(1)) || 1)-1)%4+1}`);
