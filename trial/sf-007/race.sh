# two at once, for real: usage race.sh <the migration's file>. Every pair starts together; the first holds its transaction for half a second
A=postgresql://postgres:local@127.0.0.1:5432; D=sf7race; psql $A/postgres -q -c "drop database if exists $D" -c "create database $D template sf5p2" 2>&1 | grep -v NOTICE; psql $A/$D -q -v ON_ERROR_STOP=1 -f $1 2>&1 | grep ERROR
psql $A/$D -q <<'SQL'
insert into settings (section, data) values ('maker_book', '{"wait_days":0,"least":10,"due":["completed"],"cod_excluded":false,"shipping_to":"admin"}') on conflict (section) do update set data = excluded.data;
insert into vendors (id, name) values ('00000000-0000-4000-8000-00000000000a', 'Race');
select mk_opening('00000000-0000-4000-8000-00000000000a', 1000, '2026-12-01') \g /dev/null
SQL
pair() { ( psql $A/$D -Atq -c "begin" -c "$1" -c "select pg_sleep(0.5)" -c "commit" > /tmp/claude-0/s/754515935193/scratchpad/sf/b1/seven/r1 2>&1 ) & sleep 0.15; psql $A/$D -Atq -c "${2:-$1}" > /tmp/claude-0/s/754515935193/scratchpad/sf/b1/seven/r2 2>&1; wait; echo "   first: $(sed -n 1p r1 | cut -c1-120)   second: $(sed -n 1p r2 | cut -c1-120)"; }
O='{"main":1,"day":"2026-12-01","cash":false,"orders":[{"id":1,"vendor":"00000000-0000-4000-8000-00000000000a","parts":[{"part":"5","total":100,"ibtekr":40,"maker":60,"rate":40,"from":"vendor"}]}]}'
echo "-- the same order twice"; pair "select mk_order('$O')"; echo "-- completed twice"; pair "select mk_status(1, 'completed', '2026-12-02')"; echo "-- the same refund twice"; pair "select mk_refund(1, 9, '2026-12-03', '[{\"part\":\"5\",\"amount\":50}]')"
echo "-- two refunds of 40 on the 50 that are left of a line"; pair "select mk_refund(1, 10, '2026-12-03', '[{\"part\":\"5\",\"amount\":40}]')" "select mk_refund(1, 11, '2026-12-03', '[{\"part\":\"5\",\"amount\":40}]')"
echo "-- two requests"; pair "select mk_withdraw_ask('00000000-0000-4000-8000-00000000000a', 500, '2026-12-04')"; echo "-- approved twice"; pair "select mk_withdraw_decide((select max(id) from mk_withdraws), true, '2026-12-05')"
psql $A/$D -Atq -c "select kind, count(*), sum(amount) from mk_moves group by 1 order by 1" -c "select 'balance ' || mk_balance('00000000-0000-4000-8000-00000000000a', '2026-12-05')"
