import {supabase} from './supabase';
import type {User} from '@supabase/supabase-js';
export const blank=(u?:User|null)=>({
  recipient:String(u?.user_metadata?.full_name||''),mobile:u?.phone?.replace(/^\+?91(?=\d{10}$)/,'')||'',
  street:'',area:'',landmark:'',city:'',region:'',pin:''
});
export type Delivery=ReturnType<typeof blank>;
export const address=(d:Delivery)=>[d.street,d.area,d.landmark,d.city,d.region,'India'].filter(s=>s.trim()).join(', ')+', PIN '+d.pin;
export async function readDelivery(user_id:string){
  const {data,error}=await supabase.from('delivery_defaults').select('recipient,mobile,street,area,landmark,city,region,pin').eq('user_id',user_id).maybeSingle();
  if(error)throw error;
  return data as Delivery|null;
}
export async function saveDelivery(user_id:string,d:Delivery){
  const {error}=await supabase.from('delivery_defaults').upsert({...d,user_id});
  if(error)throw error;
}
