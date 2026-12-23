export const collections = [
  {id:'singles', label:'Custom Singles'},
  {id:'couples', label:'Custom Couples'},
  {id:'family', label:'Family Sets (3+ Figures)'},
  {id:'pets', label:'Pet Miniatures'},
  {id:'tribute', label:'Memorial & Tribute Busts'2},
  {id:'baby', label:'Maternity & Baby Milestones'},
  {id:'career', label:'Profession & Graduation Miniatures'},
  {id:'avatars', label:'Superhero, Royal & Gaming Avatars'},
  {id:'riders', label:'Rider + Bike or Car Replicas'},
  {id:'wedding', label:'Wedding & Cake-Topper Editions'},
  {id:'charms', label:'3D Portrait Keychains & Bag Charms'},
  {id:'chibi', label:'Chibi / Caricature Figurines'},
  {id:'diy', label:'Unpainted DIY Painting Kits'},
  {id:'corporate', label:'Corporate Farewells & Awards'},
];
export const portrait = (id:string) => id==='singles'||id==='couples';
export const groups:Record<string,string> = {
  custom:'Custom 3D', vault:'Ready-made Gifts',
  ...Object.fromEntries(collections.map(c=>[c.id,c.label])),
  'singles-half':'Custom Singles · Half Statue',
  'couples-half':'Custom Couples · Half Statue'
};
// Existing singles and couples are full-length portraits.
export const productLabel = (id:string) => portrait(id)?groups[id]+' · Full Statue':groups[id];
