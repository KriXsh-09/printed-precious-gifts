import type {Delivery} from '../lib/delivery';
export function AddressFields({value,change}:{value:Delivery;change:(d:Delivery)=>void}){
  function field(key:keyof Delivery,title:string,max:number,autoComplete:string,id?:string){
    const tel=key==='mobile',pin=key==='pin';
    return <label className={pin?'pin-field':['city','region'].includes(key)?'half':''}>{title}
      <input id={id} value={value[key]} autoComplete={autoComplete} required={key!=='landmark'}
        inputMode={tel?'tel':pin?'numeric':'text'} maxLength={max}
        pattern={tel?'[6-9][0-9]{9}':pin?'[1-9][0-9]{5}':'.*\\S.*'}
        title={tel?'Enter a 10-digit Indian mobile number':pin?'Enter a six-digit PIN code':undefined}
        onChange={e=>change({...value,[key]:tel||pin?e.target.value.replace(/\D/g,''):e.target.value})}/>
    </label>
  }
  return <div className="address-grid">
    {field('recipient','Recipient name',100,'shipping name','cart-ship-name')}
    {field('mobile','Mobile number (+91)',10,'shipping tel-national','cart-ship-mobile')}
    {field('street','House, building and street',180,'shipping address-line1','cart-ship-address')}
    {field('area','Area or locality',100,'shipping address-line2')}
    {field('landmark','Landmark (optional)',80,'off')}
    {field('city','City',80,'shipping address-level2')}
    {field('region','State or UT',60,'shipping address-level1')}
    {field('pin','PIN code',6,'shipping postal-code')}
    <label className="half">Country<input readOnly value="India"/></label>
  </div>
}
