-- New sign-ups get a random, funny Korean-food nickname (e.g. Kimchiman, RottenKimchi, Bulgogi).
-- If the name is already taken, a number is added (Bulgogi7, Bulgogi42 ...) so every new nickname is unique.
-- Existing users keep their nicknames. Anyone can still change theirs in Settings.

create or replace function public.random_food_nickname()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  names text[] := array[
    'Kimchiman', 'RottenKimchi', 'RadishKimchi', 'Bulgogi', 'Kimbab',
    'KimchiQueen', 'KimchiKing', 'SpicyKimchi', 'SourKimchi', 'OldKimchi',
    'CucumberKimchi', 'WhiteKimchi', 'GreenOnionKimchi', 'Kkakdugi', 'Bibimbap',
    'Tteokbokki', 'Japchae', 'Samgyeopsal', 'Galbi', 'Mandu',
    'Dumpling', 'Hotteok', 'Bungeoppang', 'Sundae', 'Odeng',
    'FishCake', 'Pajeon', 'Kimchijeon', 'Jjajangmyeon', 'Jjamppong',
    'Ramyeon', 'Naengmyeon', 'Kalguksu', 'Sujebi', 'Samgyetang',
    'Doenjang', 'Gochujang', 'Ssamjang', 'Kongnamul', 'Sigeumchi',
    'Gimmari', 'Dakgalbi', 'Jokbal', 'Bossam', 'Yangnyeom',
    'ChimaekLover', 'FriedChicken', 'Tteok', 'Injeolmi', 'Songpyeon',
    'Yakgwa', 'Bingsu', 'Patbingsu', 'Sikhye', 'Makgeolli',
    'SojuBottle', 'BananaMilk', 'Dalgona', 'Gyeranppang', 'Twigim',
    'Gamjatang', 'Budaejjigae', 'KimchiStew', 'TofuStew', 'Sundubu',
    'Miyeokguk', 'Tteokguk', 'Haemul', 'Ojingeo', 'DriedSquid',
    'Myeolchi', 'Anchovy', 'Gim', 'SeaweedSnack', 'Danmuji',
    'Kimchimom', 'KimchiGrandpa', 'KimchiGrandma', 'LittleMandu', 'BigBulgogi',
    'SleepyMandu', 'HappyKimbab', 'GrumpyKimchi', 'DancingTteok', 'CrispyPajeon',
    'SneakyGochujang', 'LazyRamyeon', 'BouncyTteok', 'SillyJapchae', 'HungryHotteok'
  ];
  base text;
  candidate text;
  i int;
begin
  base := names[1 + floor(random() * array_length(names, 1))::int];
  candidate := base;
  for i in 1..30 loop
    if not exists (select 1 from public.profiles p where lower(p.nickname) = lower(candidate)) then
      return candidate;
    end if;
    candidate := base || (1 + floor(random() * case when i < 10 then 99 else 9999 end))::int;
  end loop;
  return base || substr(md5(random()::text), 1, 6);
end;
$$;

revoke all on function public.random_food_nickname() from public, anon, authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, public.random_food_nickname())
  on conflict (id) do nothing;
  return new;
end;
$$;
