-- =====================================================================
--  Café da Manhã – 9006 Suites & Reserva Madero
--  Script do banco para o Supabase.
--  Como usar: no painel do Supabase abra "SQL Editor" → "New query",
--  cole este arquivo inteiro e clique em "Run". Pode rodar mais de uma vez.
-- =====================================================================

-- ---------- Reservas ----------
create table if not exists public.reservas (
  id          text primary key default gen_random_uuid()::text,
  emp         text not null check (emp in ('9006', 'madero')),
  apto        text not null,
  hospede     text not null default '',
  acompanhante text not null default '',
  adultos    integer not null default 0 check (adultos >= 0),
  criancas    integer not null default 0 check (criancas >= 0),
  checkin     date not null,
  checkout    date not null,
  cafe        boolean not null default true,
  obs         text not null default '',
  created_at  timestamptz not null default now(),
  constraint checkout_depois_checkin check (checkout > checkin)
);
create index if not exists reservas_checkout_idx on public.reservas (checkout);
-- (atualização 26/11/2026) nome do(s) acompanhante(s) no relatório
alter table public.reservas add column if not exists acompanhante text not null default '';
-- (atualização 26/11/2026) número da reserva do sistema do hotel, em coluna própria
alter table public.reservas add column if not exists reserva text not null default '';
-- (atualização 26/11/2026) false = saída ainda não confirmada (veio do PDF, que não traz a data de saída)
alter table public.reservas add column if not exists saida_definida boolean not null default true;

-- ---------- Extras do dia (day use, café avulso, convidados) ----------
create table if not exists public.extras (
  dia       date not null,
  emp       text not null check (emp in ('9006', 'madero')),
  adultos   integer not null default 0 check (adultos >= 0),
  criancas  integer not null default 0 check (criancas >= 0),
  primary key (dia, emp)
);

-- ---------- Configuração do pedido à padaria (uma linha só) ----------
create table if not exists public.config (
  id      integer primary key default 1 check (id = 1),
  itens   jsonb not null,
  margem  numeric not null default 10
);
insert into public.config (id, itens, margem) values (1, '[
  {"nome":"Pão francês","un":"un","adulto":2,"crianca":1},
  {"nome":"Pão de queijo","un":"un","adulto":3,"crianca":2},
  {"nome":"Croissant / folhado","un":"un","adulto":1,"crianca":0.5},
  {"nome":"Bolo (fatias)","un":"fatia","adulto":1,"crianca":1},
  {"nome":"Presunto","un":"g","adulto":40,"crianca":20},
  {"nome":"Queijo mussarela","un":"g","adulto":40,"crianca":20},
  {"nome":"Leite","un":"ml","adulto":200,"crianca":250}
]'::jsonb, 10)
on conflict (id) do nothing;

-- ---------- Segurança (RLS) ----------
-- Só usuários logados (recepção / restaurante) leem e gravam.
-- Visitantes sem login não veem nada, mesmo tendo a chave pública da página.
alter table public.reservas enable row level security;
alter table public.extras   enable row level security;
alter table public.config   enable row level security;

drop policy if exists "equipe acessa reservas" on public.reservas;
drop policy if exists "equipe acessa extras"   on public.extras;
drop policy if exists "equipe acessa config"   on public.config;
create policy "equipe acessa reservas" on public.reservas for all to authenticated using (true) with check (true);
create policy "equipe acessa extras"   on public.extras   for all to authenticated using (true) with check (true);
create policy "equipe acessa config"   on public.config   for all to authenticated using (true) with check (true);

revoke all on public.reservas, public.extras, public.config from anon;
grant select, insert, update, delete on public.reservas, public.extras, public.config to authenticated;

-- ---------- Tempo real (recepção e restaurante veem as mudanças na hora) ----------
do $$
begin
  begin alter publication supabase_realtime add table public.reservas; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.extras;   exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.config;   exception when duplicate_object then null; end;
end $$;

-- =====================================================================
--  ENDURECIMENTO DE SEGURANÇA (26/11/2026) — pode rodar mais de uma vez
-- =====================================================================
-- 1) Só usuários de verdade (criados no painel). Login anônimo, mesmo se for ligado
--    por engano no futuro, não acessa nada.
drop policy if exists "equipe acessa reservas" on public.reservas;
drop policy if exists "equipe acessa extras"   on public.extras;
drop policy if exists "equipe acessa config"   on public.config;
create policy "equipe acessa reservas" on public.reservas for all to authenticated
  using ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false)
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);
create policy "equipe acessa extras" on public.extras for all to authenticated
  using ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false)
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);
create policy "equipe acessa config" on public.config for all to authenticated
  using ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false)
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);

-- 2) Limites de tamanho e valores (ninguém enche o banco com lixo nem números absurdos)
alter table public.reservas drop constraint if exists reservas_limites;
alter table public.reservas add constraint reservas_limites check (
  char_length(id) <= 120 and char_length(apto) between 1 and 20 and char_length(reserva) <= 30
  and char_length(hospede) <= 200 and char_length(acompanhante) <= 600 and char_length(obs) <= 600
  and adultos <= 30 and criancas <= 30
  and checkin >= date '2024-01-01' and checkout <= date '2030-12-31'
  and checkout - checkin <= 400);
alter table public.extras drop constraint if exists extras_limites;
alter table public.extras add constraint extras_limites check (adultos <= 500 and criancas <= 500);
alter table public.config drop constraint if exists config_limites;
alter table public.config add constraint config_limites check (
  jsonb_typeof(itens) = 'array' and jsonb_array_length(itens) <= 60
  and pg_column_size(itens) <= 20000 and margem between 0 and 100);

-- (atualização 26/11/2026) marca de "reserva conferida" pela recepção — quem e quando
alter table public.reservas add column if not exists conferida boolean not null default false;
alter table public.reservas add column if not exists conferida_em timestamptz;
alter table public.reservas add column if not exists conferida_por text not null default '';
alter table public.reservas drop constraint if exists reservas_conferida_limite;
alter table public.reservas add constraint reservas_conferida_limite check (char_length(conferida_por) <= 200);

-- =====================================================================
--  (atualização 30/11/2026) HISTÓRICO DA RELAÇÃO DO CAFÉ
--  Uma linha por dia com a relação como ficou (os dois empreendimentos).
--  O site grava sozinho hoje e os próximos dias; depois que o dia passa, não muda mais
--  (só se alguém clicar em "Regravar"). Ninguém da equipe apaga histórico pelo site.
-- =====================================================================
create table if not exists public.historico (
  dia        date primary key,
  dados      jsonb not null,
  salvo_em   timestamptz not null default now(),
  salvo_por  text not null default ''
);
alter table public.historico drop constraint if exists historico_limites;
alter table public.historico add constraint historico_limites check (
  jsonb_typeof(dados) = 'object' and pg_column_size(dados) <= 300000
  and char_length(salvo_por) <= 200
  and dia between date '2024-01-01' and date '2030-12-31');
alter table public.historico enable row level security;
drop policy if exists "equipe acessa historico" on public.historico;
create policy "equipe acessa historico" on public.historico for all to authenticated
  using ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false)
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);
revoke all on public.historico from anon;
revoke delete, truncate, references, trigger on public.historico from authenticated;
grant select, insert, update on public.historico to authenticated;

-- =====================================================================
--  (atualização 02/12/2026) CAFÉ MARCADO À MÃO
--  "com" / "sem" = a recepção mudou o café daquela estadia; vale nos dias
--  seguintes mesmo quando o PDF ou a regra do nº da reserva dizem outra coisa.
-- =====================================================================
alter table public.reservas add column if not exists cafe_manual text not null default '';
alter table public.reservas drop constraint if exists reservas_cafe_manual;
alter table public.reservas add constraint reservas_cafe_manual check (cafe_manual in ('', 'com', 'sem'));

-- =====================================================================
--  (atualização 02/12/2026) MARCAS DE CAFÉ GUARDADAS À PARTE
--  A mesma marca de cima, por empreendimento + reserva + apto, numa tabela
--  separada: não se perde quando a estadia é apagada ("Excluir relação")
--  e vale de novo quando o PDF daquela reserva é importado outra vez.
-- =====================================================================
create table if not exists public.cafe_marcas (
  emp           text not null check (emp in ('9006', 'madero')),
  reserva       text not null,
  apto          text not null,
  cafe_manual   text not null default '' check (cafe_manual in ('', 'com', 'sem')),
  atualizado_em timestamptz not null default now(),
  primary key (emp, reserva, apto)
);
alter table public.cafe_marcas drop constraint if exists cafe_marcas_limites;
alter table public.cafe_marcas add constraint cafe_marcas_limites check (
  char_length(reserva) between 1 and 30 and char_length(apto) between 1 and 20);
alter table public.cafe_marcas enable row level security;
drop policy if exists "equipe acessa marcas" on public.cafe_marcas;
create policy "equipe acessa marcas" on public.cafe_marcas for all to authenticated
  using ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false)
  with check ((select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)) = false);
revoke all on public.cafe_marcas from anon;
revoke delete, truncate, references, trigger on public.cafe_marcas from authenticated;
grant select, insert, update on public.cafe_marcas to authenticated;
