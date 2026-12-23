import { UserRound, Heart, UsersRound, PawPrint, Flower2, Baby, GraduationCap, Crown, Bike, CakeSlice, KeyRound, Smile, Palette, Trophy } from 'lucide-react';

export const collections = [
  {id:'singles', label:'Custom Singles', icon:UserRound},
  {id:'couples', label:'Custom Couples', icon:Heart},
  {id:'family', label:'Family Sets (3+ Figures)', icon:UsersRound},
  {id:'pets', label:'Pet Miniatures', icon:PawPrint},
  {id:'tribute', label:'Memorial & Tribute Busts', icon:Flower2},
  {id:'baby', label:'Maternity & Baby Milestones', icon:Baby},
  {id:'career', label:'Profession & Graduation Miniatures', icon:GraduationCap},
  {id:'avatars', label:'Superhero, Royal & Gaming Avatars', icon:Crown},
  {id:'riders', label:'Rider + Bike or Car Replicas', icon:Bike},
  {id:'wedding', label:'Wedding & Cake-Topper Editions', icon:CakeSlice},
  {id:'charms', label:'3D Portrait Keychains & Bag Charms', icon:KeyRound},
  {id:'chibi', label:'Chibi / Caricature Figurines', icon:Smile},
  {id:'diy', label:'Unpainted DIY Painting Kits', icon:Palette},
  {id:'corporate', label:'Corporate Farewells & Awards', icon:Trophy},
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
