import sys,json,decimal,fractions
F=fractions.Fraction;D=decimal.Decimal;decimal.getcontext().prec=1000
count=held=0
for line in sys.stdin:
 x=json.loads(line);a,b=x["a"],x["b"];s=x["status"]
 if a is None or b is None or F(b)==0:
  assert s=="verified",x; assert x["e"]["value"] is None
  assert x["e"]["reason"]==("missing-input" if a is None or b is None else "zero-denominator")
 else:
  exact=F(a)/F(b)*(100 if x["rep"]=="percent" else 1)
  if abs(exact)>F(10**100):
   assert s=="held" and x["reason"]=="ratio-out-of-range",x;held+=1;count+=1;continue
  if exact==0: rounded=D(0)
  else:
   v=D(exact.numerator)/D(exact.denominator)
   rounded=v.quantize(D(1).scaleb(v.adjusted()-14),rounding=decimal.ROUND_HALF_UP)
  if s=="held":
   assert x["reason"] in ("ratio-not-representable","ratio-rounding-not-representable"),x
   f=float(rounded);assert not f or F(str(f))!=F(rounded),x
   held+=1
  else:
   e=x["e"];assert F(e["value"])==F(rounded),(x,rounded)
   assert F(int(e["exact"]["numerator"]),int(e["exact"]["denominator"]))==exact
   assert e["rounded"]==(F(rounded)!=exact)
 count+=1
print(f"PASS {count} independent seeded exact rational/15-significant rounding checks ({held} known out-of-range or nonrepresentable ratios held).")
