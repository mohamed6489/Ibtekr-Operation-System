# usage: alltests.sh <template db> <workers>: every SQL test of the repository on copies of the database, in parallel
A=postgresql://postgres:local@127.0.0.1:5432; T=$1; N=${2:-3}; O=/tmp/claude-0/s/754515935193/scratchpad/sf/b1/six/all; rm -rf $O; mkdir -p $O; cd /home/user/Ibtekr-Operation-System
for w in $(seq 1 $N); do psql $A/postgres -q -c "drop database if exists ${T}_w$w" -c "create database ${T}_w$w template $T" 2>/dev/null; done
ls supabase/tests/*.sql | grep -v '/_' > $O/list
for w in $(seq 1 $N); do ( awk -v n=$N -v w=$w 'NR%n==w%n' $O/list | while read f; do if psql $A/${T}_w$w -v ON_ERROR_STOP=1 -q -f $f > $O/$(basename $f).log 2>&1; then echo ok $f; else echo FAIL $f; fi; done > $O/w$w ) & done; wait
echo "ok $(cat $O/w* | grep -c '^ok') fail $(cat $O/w* | grep -c '^FAIL')"; cat $O/w* | grep '^FAIL' | while read x f; do echo "$f: $(grep -m1 ERROR $O/$(basename $f).log | cut -c1-260)"; done
