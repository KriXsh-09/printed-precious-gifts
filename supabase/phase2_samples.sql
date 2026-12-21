-- Optional staging-only examples for the four storefront flows.
-- Only replace the exact synthetic starter rows when still unused.
begin;
update public.products set title = 'Doctor Miniature',
 description = 'A custom figurine in a white coat, made from your reference photo. Pick a height for a desk or bookshelf.',
 image = '/collection.webp#singles'
 where id=1 and title='Test figurine' and image='/sample.png' and collection_id='singles'
 and description='Test size selection and private uploads' and not exists(select 1 from public.orders where product_id=1);
update public.products set title = 'Ripple Vase',
 description = 'A sculptural 3D-printed vase for dried flowers. Ready to ship in a soft ivory finish. Flowers not included.',
 image = '/collection.webp#vault',price_4in=null,price_6in=null,price_8in=null
 where id=2 and title='Test gift' and image='/sample.png' and collection_id='vault'
 and description='Ready-made checkout fixture' and not exists(select 1 from public.orders where product_id=2);
insert into public.products(title,description,price,price_4in,price_6in,price_8in,image,collection_id,is_popular)
select 'Ivory Ganesha','A seated Ganesha with gold detailing. Share a reference photo of the statue you would like us to model.',500,500,750,1000,'/collection.webp#divine','divine',true
where not exists(select 1 from public.products where collection_id='divine');
insert into public.products(title,description,price,price_4in,price_6in,price_8in,image,collection_id,is_popular)
select 'Wedding Couple','Two miniatures on a shared base. Use a photo showing both faces and the outfits you want to recreate.',1500,1500,2000,2500,'/collection.webp#couples','couples',true
where not exists(select 1 from public.products where collection_id='couples');
commit;
