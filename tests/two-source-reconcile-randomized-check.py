import json,sys,fractions,collections
F=fractions.Fraction;count=rows=0
for line in sys.stdin:
 x=json.loads(line);r=x['result'];assert r['status']=='verified-read-only',r
 L={k:(i,None if v is None else F(v)) for i,(k,v) in enumerate(x['left'])};R={k:(i,None if v is None else F(v)) for i,(k,v) in enumerate(x['right'])};keys=list(L)+[k for k in R if k not in L]
 assert [e['key'] for e in r['rows']]==keys
 counts=collections.Counter()
 for e in r['rows']:
  a=L.get(e['key']);b=R.get(e['key'])
  assert e['leftRow']==(a[0] if a else None) and e['rightRow']==(b[0] if b else None)
  if not a:expected='right-key-only'
  elif not b:expected='left-key-only'
  elif a[1] is None and b[1] is None:expected='both-values-missing'
  elif a[1] is None:expected='left-value-missing'
  elif b[1] is None:expected='right-value-missing'
  else:expected='match' if a[1]==b[1] else 'conflict'
  assert e['status']==expected
  if expected in ('match','conflict'):
   d=e['difference'];assert F(int(d['numerator']),int(d['denominator']))==b[1]-a[1]
  else:assert e['difference'] is None
  counts[expected]+=1;rows+=1
 for k,v in r['counts'].items():assert counts[k]==v
 count+=1
print(f'PASS {count} independent seeded table comparisons, {rows} exact union row/status/rational difference checks.')
