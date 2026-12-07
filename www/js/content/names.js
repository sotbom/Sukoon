// Pseudonyms describe a chosen name, never a verified character trait.
export const ADJECTIVES = ['Quiet','Still','Gentle','Calm','Warm','Bright','Kind','Steady','Patient','Open','Morning','Evening','Amber','Silver','Golden','Soft','Sunny','Serene','Mellow','Tender','Humble','Hopeful','Joyful','Thoughtful','Curious','Playful','Peaceful','Cheerful','Graceful','Dreamy','Radiant','Breezy','Misty','Dewy','Velvet','Cosy','Dappled','Rustic','Verdant','Blooming','Wandering','Luminous','Tranquil','Fresh','Clear','Subtle','Brave','Earnest','Sincere','Friendly','Mindful','Gentlehearted','Resilient','Evergreen','Rosy','Starlit','Moonlit','Sunlit','Twilight','Dawnlit','Autumnal','Springlike','Quiethearted','Lighthearted'];
export const ELEMENTS = ['Jasmine','Kinnow','River','Chinar','Monsoon','Cedar','Indus','Orchard','Deodar','Meadow','Harbour','Lantern','Falcon','Willow','Saffron','Rose','Lotus','Marigold','Tulip','Daisy','Iris','Lily','Lavender','Magnolia','Hibiscus','Daffodil','Poppy','Camellia','Sunflower','Gardenia','Basil','Mint','Cardamom','Cinnamon','Clove','Almond','Walnut','Pistachio','Mango','Peach','Apricot','Plum','Pomegranate','Fig','Olive','Mulberry','Guava','Lychee','Tamarind','Date','Lemon','Orange','Nectarine','Juniper','Acacia','Banyan','Neem','Maple','Oak','Pine','Birch','Cypress','Fern','Clover','Moss','Reed','Bamboo','Petal','Blossom','Leaf','Grove','Garden','Valley','Brook','Stream','Spring','Pebble','Dune','Cloud','Rain','Dew','Snowflake','Breeze','Horizon','Moon','Star','Comet','Aurora','Sparrow','Dove','Robin','Nightingale','Kingfisher','Butterfly','Firefly','Seashell'];
export function splitHandle(handle = '') {
  const [adjective, ...rest] = handle.split(' ');
  return { adjective: ADJECTIVES.includes(adjective) ? adjective : ADJECTIVES[0], element: ELEMENTS.includes(rest.join(' ')) ? rest.join(' ') : ELEMENTS[0] };
}
export function makeHandle(adjective, element) {
  if (!ADJECTIVES.includes(adjective) || !ELEMENTS.includes(element)) throw new Error('Choose a name from the lists');
  return `${adjective} ${element}`;
}
export function suggestHandle(reserved = []) {
  for (let i=0; i<100; i++) {
    const name = makeHandle(ADJECTIVES[Math.floor(Math.random()*ADJECTIVES.length)], ELEMENTS[Math.floor(Math.random()*ELEMENTS.length)]);
    if (!reserved.includes(name)) return name;
  }
  return ADJECTIVES.flatMap(a => ELEMENTS.map(e => `${a} ${e}`)).find(n => !reserved.includes(n));
}
