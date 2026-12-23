-- Sample inventory for staging only. Keep existing products and prices.
with samples(category,title,description,sizes) as (values
  ('singles-half','Personalised Half Statue','A waist-up portrait with your hairstyle, expression and outfit. Choose a clear front-facing photo.','{"4":449,"6":649,"8":849}'::jsonb),
  ('couples-half','Together • Couple Half Statue','Two waist-up portraits on a shared base. Upload a photo showing both faces and outfits.','{"4":999,"6":1499,"8":1999}'::jsonb),
  ('family','Family of Three','A group portrait of three people on a single base. Choose a family photo that shows everyone clearly.','{"4":2299,"6":3399,"8":4499}'::jsonb),
  ('pets','My Pet Miniature','A custom miniature of your pet with its distinctive coat and markings. Share a well-lit photo of your pet.','{"4":699,"6":999,"8":1299}'::jsonb),
  ('tribute','Bronze-Finish Tribute Bust','A portrait bust with a bronze-style finish and dark plinth. Choose a favourite portrait with clear facial details.','{"4":899,"6":1299,"8":1699}'::jsonb),
  ('baby','First Embrace','A parent and baby keepsake inspired by a photo of a quiet moment together.','{"4":1199,"6":1799,"8":2399}'::jsonb),
  ('career','Graduation Day','A personalised graduation portrait with a mortarboard, gown and diploma. Use a photo from your celebration.','{"4":799,"6":1199,"8":1599}'::jsonb),
  ('avatars','Royal Adventure Avatar','Turn a portrait into an original royal character with a crown, cape and armour.','{"4":899,"6":1299,"8":1699}'::jsonb),
  ('riders','Rider & Motorcycle','A miniature of the rider and their motorcycle. Upload a photo showing the rider and the bike together.','{"4":1599,"6":2399,"8":3199}'::jsonb),
  ('wedding','Wedding Day Cake Topper','A couple in wedding attire inspired by your photo. For display on a separate food-safe platform.','{"4":1499,"6":2199,"8":2899}'::jsonb),
  ('charms','Pocket Portrait Keychain','A miniature face charm with a keyring. Use a close-up photo that shows your hair and expression.','{"2":399,"1.5":299,"2.5":499}'::jsonb),
  ('chibi','Little Me Chibi','A playful portrait with oversized eyes, a big head and your favourite outfit.','{"4":599,"6":899,"8":1199}'::jsonb),
  ('diy','Paint Your Own Miniature','A custom unpainted figurine with a starter set of colours and a brush. Use a photo with a clear pose.','{"4":499,"6":699,"8":899}'::jsonb),
  ('corporate','Star Performer Award','A personalised desk figurine holding a gold-coloured star. Choose a portrait of the person being celebrated.','{"4":999,"6":1499,"8":1999}'::jsonb)
)
insert into public.products(collection_id,title,description,image,price,size_prices,price_4in,price_6in,price_8in)
select category,title,description,'/gifts/'||category||'.webp',
  (select min(value::numeric) from jsonb_each_text(sizes)),sizes,
  (sizes->>'4')::numeric,(sizes->>'6')::numeric,(sizes->>'8')::numeric
from samples where not exists (select 1 from public.products p where p.collection_id=category);
