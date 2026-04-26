#!/usr/bin/env bash
# Prints coverage from the most recent backend JaCoCo run (CSV) and the most
# recent frontend Vitest+v8 run (JSON summary). Run ./test.sh first to refresh.
set -euo pipefail
cd "$(dirname "$0")"

echo "==> Backend (JaCoCo)"
if [ ! -f backend/target/site/jacoco/jacoco.csv ]; then
  echo "    no report at backend/target/site/jacoco/jacoco.csv — run ./test.sh"
else
  python3 - <<'PY'
import csv
total_instr = total_instr_missed = total_branch = total_branch_missed = 0
classes = []
with open('backend/target/site/jacoco/jacoco.csv') as f:
    for row in csv.DictReader(f):
        mi = int(row['INSTRUCTION_MISSED']); ci = int(row['INSTRUCTION_COVERED'])
        mb = int(row['BRANCH_MISSED']);     cb = int(row['BRANCH_COVERED'])
        if mi + ci == 0:
            continue  # interfaces / data-only classes get filtered
        total_instr += mi + ci; total_instr_missed += mi
        total_branch += mb + cb; total_branch_missed += mb
        classes.append((row['PACKAGE'], row['CLASS'], mi, ci, mb, cb))

def pct(missed, total):
    return '100%' if total == 0 else f'{(total - missed) * 100 / total:.0f}%'

print(f"    Total  instr={pct(total_instr_missed, total_instr)}  branch={pct(total_branch_missed, total_branch)}")
print()
print(f"    {'package.Class':50s} instr  branch  notes")
print(f"    {'-'*72}")
for pkg, cls, mi, ci, mb, cb in classes:
    fq = f'{pkg}.{cls}'
    instr_pct = pct(mi, mi + ci)
    branch_pct = pct(mb, mb + cb)
    flag = '' if (mi == 0 and mb == 0) else f'(missed instr={mi}, branch={mb})'
    print(f'    {fq:50s} {instr_pct:>5s}  {branch_pct:>5s}  {flag}')
PY
fi

echo
echo "==> Frontend (V8)"
if [ ! -f frontend/coverage/coverage-summary.json ]; then
  echo "    no JSON summary; raw text report from last run was printed by ./test.sh"
else
  python3 - <<'PY'
import json
with open('frontend/coverage/coverage-summary.json') as f:
    data = json.load(f)
total = data.get('total', {})
def pct(k): return f"{total.get(k, {}).get('pct', 0):.2f}%"
print(f"    Total stmts={pct('statements')} branch={pct('branches')} fn={pct('functions')} lines={pct('lines')}")
print()
print(f"    {'file':40s} stmts  branch fn     lines")
print(f"    {'-'*72}")
for path, m in sorted(data.items()):
    if path == 'total':
        continue
    short = path.replace('/Users/gd/workspace/java/crm-sb/frontend/', '')
    full = all(m[k]['pct'] == 100 for k in ('statements','branches','functions','lines'))
    if full:
        continue
    s, b, f, l = (f"{m[k]['pct']:.1f}%" for k in ('statements','branches','functions','lines'))
    print(f"    {short:40s} {s:6s} {b:6s} {f:6s} {l:6s}  covered fn={m['functions']['covered']}/{m['functions']['total']}")
PY
fi
