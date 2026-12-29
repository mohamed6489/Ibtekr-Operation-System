# the trial on the structure of the staging shop, beside what the old site shows in every list. usage: real.sh load | real.sh ask
A=postgresql://postgres:local@127.0.0.1:5432; D=/tmp/claude-0/s/754515935193/scratchpad/sf/b1; cd /home/user/Ibtekr-Operation-System
if [ "$1" = load ]; then ( cd $D/stg2 && node load.mjs > load.sql ); psql $A/postgres -q -c "drop database if exists sf6r" -c "create database sf6r template sf6t"; psql $A/sf6r -v ON_ERROR_STOP=1 -q -f $D/stg2/load.sql 2>&1 | head -5
psql $A/sf6r -q -v ON_ERROR_STOP=1 <<'SQL'
create table line (t text); \copy line from 'tests/fixtures/urls-2026-12.txt' with (format csv, delimiter E'\x01', quote E'\x02')
create table line2 (t text); \copy line2 from 'tests/fixtures/titles-2026-12.txt' with (format csv, delimiter E'\x01', quote E'\x02')
create table asked as select u[2] as kind, u[3] as lang, u[4]::bigint as id, u[6] as path, nullif(w[3], '-')::int as shown, row_number() over () as n, null::int as total from (select string_to_array(t, E'\t') u from line where t !~ '^#' and t <> '') a join (select string_to_array(t, E'\t') w from line2 where t !~ '^#' and t <> '') b on b.w[1] = a.u[6] where u[2] in ('shop', 'category', 'brand', 'attribute');
SQL
psql $A/sf6r -Atc "select count(*), count(shown) from asked" -c "select count(*), count(*) filter (where lang='ar') from products" -c "select count(*) from sf_terms"; exit; fi
for w in 0 1 2; do psql $A/sf6r -q -c "update asked set total = (sf_list(jsonb_build_object('kind', kind, 'lang', lang, 'id', id))->>'total')::int where n % 3 = $w" & done; wait
psql $A/sf6r -Atc "select kind, lang, count(*) as lists, count(*) filter (where total = shown) as same, count(*) filter (where abs(total - shown) <= greatest(2, shown * 0.03)) as near, count(*) filter (where total is null) as none, sum(shown) as shown, sum(total) as total from asked group by 1, 2 order by 1, 2"
