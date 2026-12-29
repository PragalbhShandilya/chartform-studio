import sys,json,decimal,fractions
D=decimal.Decimal;F=fractions.Fraction;decimal.getcontext().prec=1000
exp={'units':0,'thousands':3,'millions':6,'billions':9}
count=held=0
for line in sys.stdin:
 x=json.loads(line);v=x['v'];shift=exp[x['src']]-exp[x['dst']]
 if v is None: assert x['status']=='verified' and x['e']['canonicalAfter'] is None
 else:
  d=D(v).scaleb(shift)
  if x['status']=='held':
   assert x['reason'] in ('scaled-value-out-of-range-or-underflow','scaled-value-not-exactly-representable'),x
   f=float(d)
   assert abs(d)>D('1e100') or not f and d or F(str(f))!=F(d),x
   held+=1
  else:
   assert x['shift']==shift
   assert F(x['e']['canonicalAfter'])==F(d),x
   assert F(x['e']['canonicalBefore'])==F(v),x
 count+=1
print(f"PASS {count} independent exact Decimal scaling cases ({held} out-of-range or precision-loss refusals checked).")
