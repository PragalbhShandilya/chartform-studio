from pathlib import Path
import io,zipfile,re,json,hashlib,sys
assert len(sys.argv)==4
p=Path(sys.argv[1]);three=Path(sys.argv[2]);out=Path(sys.argv[3]);assert out.is_dir()
baseline=p.read_bytes();template=three.read_bytes()
h=lambda b:hashlib.sha256(b).hexdigest()
assert h(baseline)=='a14eea827b462cc5596df49fbe7a7b24e2fd78558481812c1116a6503a527a4e'
assert h(template)=='07fa72511e597ea02a72cec7c8378ea1b0e515831a5661d4e3fa4ee7659897bd'
bookname='ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx';chartname='ppt/charts/chart1.xml';sheetname='xl/worksheets/sheet1.xml';tablename='xl/tables/table1.xml';stringsname='xl/sharedStrings.xml'
def unwrap(blob):
 with zipfile.ZipFile(io.BytesIO(blob)) as z:return {n:z.read(n) for n in z.namelist() if not n.endswith('/')}
cases=[]
def emit(name,blob,status='held',expect=None):
 path=out/f'variant-{len(cases):03}.pptx';path.write_bytes(blob);cases.append({'name':name,'file':path.name,'status':status,'expect':expect})
def pack(parts):
 out=io.BytesIO()
 with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
  for k,v in parts.items():z.writestr(k,v)
 return out.getvalue()
def replace(d,part,old,new):
 old=old.encode();new=new.encode();assert old in d[part],(part,old)
 d[part]=d[part].replace(old,new,1)
passed=0
def mutation(name,part,old,new,inner=True):
 global passed
 o=unwrap(baseline)
 if inner:
  z=unwrap(o[bookname]);replace(z,part,old,new);o[bookname]=pack(z)
 else:replace(o,part,old,new)
 emit(name,pack(o));passed+=1
for name,old,new in [
 ('wrong chart category range','$A$2:$A$6','$A$2:$A$5'),
 ('wrong chart numeric range','$B$2:$B$6','$B$2:$B$7'),
 ('wrong column range','$C$2:$C$6','$B$2:$B$6'),
 ('wrong series header range','$B$1','$C$1'),
 ('relative formula','Sheet1!$A$2:$A$6','Sheet1!A2:A6'),
 ('unsupported workbook ref','Sheet1!$A$2:$A$6','[book.xlsx]Sheet1!$A$2:$A$6'),
 ('wrong ptCount','<c:ptCount val="5"/>','<c:ptCount val="4"/>'),
 ('duplicated idx','<c:pt idx="4"><c:v>May</c:v>','<c:pt idx="3"><c:v>May</c:v>'),
 ('idx gap','<c:pt idx="4"><c:v>May</c:v>','<c:pt idx="5"><c:v>May</c:v>'),
 ('extra category point','<c:pt idx="4"><c:v>May</c:v></c:pt>','<c:pt idx="4"><c:v>May</c:v></c:pt><c:pt idx="5"><c:v>Jun</c:v></c:pt>'),
 ('missing numeric point','<c:pt idx="4"><c:v>0</c:v></c:pt>',''),
 ('wrong raw numeric cache','<c:pt idx="4"><c:v>0</c:v>','<c:pt idx="4"><c:v>5</c:v>'),
 ('wrong category cache','<c:pt idx="4"><c:v>May</c:v>','<c:pt idx="4"><c:v>June</c:v>'),
 ('numeric cache formatting','<c:formatCode>General</c:formatCode>','<c:formatCode>0%</c:formatCode>'),
 ('unknown cache ext','</c:numCache>','<c:extLst/></c:numCache>'),
 ('extra chart formula','</c:val>','<c:f>Sheet1!$A$1</c:f></c:val>'),
 ('unknown external ref','<c:externalData r:id="rId3"','<c:externalData r:id="rId4"'),
 ('style-only chart alteration','<c:idx val="0"/>','<c:idx val="2"/>')
]:mutation(name,chartname,old,new,False)
for name,old,new in [
 ('wrong sheet dimension','ref="A1:D7"','ref="A1:D6"'),
 ('incorrect active selection','activeCell="A7"','activeCell="A6"'),
 ('row hidden','<row r="6"','<row hidden="1" r="6"'),
 ('row style override','<row r="6"','<row s="2" r="6"'),
 ('column hidden','<col min="1"','<col hidden="1" min="1"'),
 ('wrong physical row','<row r="6"','<row r="7"'),
 ('duplicate physical cell','<c r="C6" s="1"><v>-2</v></c>','<c r="C6" s="1"><v>-2</v></c><c r="C6" s="1"><v>-2</v></c>'),
 ('missing cell','<c r="B6" s="1"><v>0</v></c>',''),
 ('hidden style reference','<c r="C6" s="1"','<c r="C6" s="999"'),
 ('non-General cell type','<c r="B6" s="1"','<c r="B6" s="1" t="str"'),
 ('formula injected','<c r="B6" s="1"><v>0</v>','<c r="B6" s="1"><f>SUM(B2:B5)</f><v>0</v>'),
 ('wrong raw value','<c r="C6" s="1"><v>-2</v>','<c r="C6" s="1"><v>-3</v>'),
 ('numeric lexical alias','<c r="B6" s="1"><v>0</v>','<c r="B6" s="1"><v>-0</v>'),
 ('shared string alias','<c r="A6" s="1" t="s"><v>7</v>','<c r="A6" s="1" t="s"><v>6</v>'),
 ('missing string ref','<c r="A6" s="1" t="s"><v>7</v>','<c r="A6" s="1" t="s"><v>99</v>'),
 ('nonempty trailing row','<row r="7" spans="1:4" x14ac:dyDescent="0.2"/>','<row r="7" spans="1:4" x14ac:dyDescent="0.2"><c r="A7" s="1"><v>1</v></c></row>'),
 ('extra hidden ghost row','<row r="7" spans="1:4" x14ac:dyDescent="0.2"/>','<row r="7" spans="1:4" x14ac:dyDescent="0.2"/><row r="8" hidden="1"/>'),
 ('conditional formatting','<pageMargins ','<conditionalFormatting sqref="B2"><cfRule dxfId="0"/></conditionalFormatting><pageMargins '),
 ('sheet filter','<pageMargins ','<autoFilter ref="A1:C6"/><pageMargins '),
 ('sheet table owner','<tablePart r:id="rId1"/>','<tablePart r:id="rId2"/>'),
 ('sheet table duplicate','<tableParts count="1">','<tableParts count="2"><tablePart r:id="rId1"/>')
]:mutation(name,sheetname,old,new)
for name,old,new in [
 ('table range mismatch','ref="A1:C6"','ref="A1:C5"'),
 ('table extra rows','ref="A1:C6"','ref="A1:C7"'),
 ('table wrong columns','ref="A1:C6"','ref="A1:D6"'),
 ('table wrong border','tableBorderDxfId="0"','tableBorderDxfId="1"'),
 ('column dxf reference','<tableColumn id="2"','<tableColumn dataDxfId="0" id="2"'),
 ('table autofiltration','<tableColumns ','<autoFilter ref="A1:C6"/><tableColumns '),
 ('table column count','<tableColumns count="3">','<tableColumns count="2">'),
 ('table header wrong','name="Actual"','name="Revenue"')
]:mutation(name,tablename,old,new)
for name,old,new in [
 ('string count mismatch','count="8" uniqueCount="8"','count="7" uniqueCount="8"'),
 ('string unique count mismatch','count="8" uniqueCount="8"','count="8" uniqueCount="7"'),
 ('duplicate string alias','<t>May</t>','<t>APR</t>'),
 ('extra shared string','</sst>','<si><t>Ghost</t></si></sst>')
]:mutation(name,stringsname,old,new)
mutation('unsafe dxf style expansion','xl/styles.xml','<dxf><border','<dxf><numFmt numFmtId="9" formatCode="0%"/><border')
mutation('active slicer extension','xl/styles.xml','<x14:slicerStyles defaultSlicerStyle="SlicerStyleLight1"/>','<x14:slicerStyles defaultSlicerStyle="SlicerStyleLight1"><x14:slicerStyle/></x14:slicerStyles>')
mutation('sheet relationship ownership','xl/worksheets/_rels/sheet1.xml.rels','../tables/table1.xml','../tables/table2.xml')
mutation('external worksheet link','xl/worksheets/_rels/sheet1.xml.rels','Target="../tables/table1.xml"','Target="https://invalid.example/table.xml" TargetMode="External"')
mutation('hidden workbook sheet','xl/workbook.xml','name="Sheet1"','name="Sheet1" state="hidden"')
mutation('chart workbook relation changed','ppt/charts/_rels/chart1.xml.rels','../embeddings/Microsoft_Excel_Worksheet1.xlsx','../embeddings/Microsoft_Excel_Worksheet2.xlsx',False)
assert h(p.read_bytes())==h(baseline)
print('Prepared',passed,'malformed variants for actual browser refusal checks; original source files untouched.')
# Matching malformed source/cache values must still be rejected, never merely
# accepted because both sides agree on invalid precision or alias semantics.
def coherent_numeric(raw):
 o=unwrap(baseline);z=unwrap(o[bookname])
 replace(z,sheetname,'<c r="B2" s="1"><v>4</v></c>',f'<c r="B2" s="1"><v>{raw}</v></c>')
 replace(o,chartname,'<c:pt idx="0"><c:v>4</c:v></c:pt>',f'<c:pt idx="0"><c:v>{raw}</c:v></c:pt>')
 o[bookname]=pack(z);return pack(o)
def held_blob(blob,code=None):
 global passed
 emit('coherent or inventory malformed '+str(passed),blob);passed+=1
for raw in ['-0','0.0','01','1e100','1e+0','1.234567890123456','9.999999999999999','5e-324','1e-309','1e+101','1.0000000000000001','&#49;']:
 held_blob(coherent_numeric(raw))
positive=0
for raw in ['1.25','-0.125','0.000001','-1e-7','1e+21','1e+100','1.23456789012345','0']:
 emit('canonical numeric '+raw,coherent_numeric(raw),'verified',{'raw':raw});positive+=1
# Matching source and both native caches still cannot duplicate an existing
# category by Unicode compatibility/case aliases.
def coherent_category(label):
 o=unwrap(baseline);z=unwrap(o[bookname]);replace(z,stringsname,'<t>May</t>',f'<t>{label}</t>')
 o[chartname]=o[chartname].replace(b'<c:pt idx="4"><c:v>May</c:v></c:pt>',f'<c:pt idx="4"><c:v>{label}</c:v></c:pt>'.encode())
 o[bookname]=pack(z);return pack(o)
for label in ['JAN','Ｊａｎ',' Jan','_x000D_','&amp;','A\u200b','&#65;']:
 held_blob(coherent_category(label))
emit('literal category rename',coherent_category('June'),'verified',{'category':'June'});positive+=1
# Exact upper bound and mismatched row witnesses. Table alias/union and
# multiple ownership rejected even if a corresponding source could exist.
for name,old,new in [
 ('too few rows','ref="A1:C6"','ref="A1:C3"'),
 ('too many rows','ref="A1:C6"','ref="A1:C102"'),
 ('leading-zero row','ref="A1:C6"','ref="A1:C06"'),
 ('absolute table alias','ref="A1:C6"','ref="$A$1:$C$6"'),
 ('sheet-qualified table alias','ref="A1:C6"','ref="Sheet1!A1:C6"'),
 ('table union alias','ref="A1:C6"','ref="A1:C6,A1:C6"'),
 ('table shifted start','ref="A1:C6"','ref="A2:C6"'),
]:mutation(name,tablename,old,new)
# Extra/case-colliding ZIP parts and orphan directories, including shared
# sheet/table resources under a different ownership identity.
for name in ['xl/worksheets/Sheet1.xml','XL/styles.xml','xl/tables/table2.xml','xl/other/']:
 o=unwrap(baseline);z=unwrap(o[bookname]);z[name]=b'';o[bookname]=pack(z);held_blob(pack(o))
for name in ['ppt/charts/Chart1.xml','ppt/embeddings/other.xlsx','ghost/','../evil.xml']:
 o=unwrap(baseline);o[name]=b'';held_blob(pack(o))
# In-memory independent synthetic stress fixture construction from known shell.
# No output files or Office desktop claims.
def extended_rows(n):
 o=unwrap(template);z=unwrap(o[bookname]);end=n+1;blank=end+1
 cats=['Jan','Feb','Mar']+[f'R{i:03}' for i in range(4,n+1)]
 actual=['4','5','6']+[str(i) for i in range(4,n+1)]
 plan=['5','5','5']+['5']*(n-3)
 chart=o[chartname].decode()
 for j,old in enumerate(re.findall(r'<c:ser>.*?</c:ser>',chart,re.S)):
  col='BC'[j];vals=[actual,plan][j]
  def points(values):return ''.join(f'<c:pt idx="{i}"><c:v>{v}</c:v></c:pt>' for i,v in enumerate(values))
  new=old.replace('Sheet1!$A$2:$A$4',f'Sheet1!$A$2:$A${end}').replace(f'Sheet1!${col}$2:${col}$4',f'Sheet1!${col}$2:${col}${end}')
  new=re.sub(r'<c:cat>.*?</c:cat>',f'<c:cat><c:strRef><c:f>Sheet1!$A$2:$A${end}</c:f><c:strCache><c:ptCount val="{n}"/>{points(cats)}</c:strCache></c:strRef></c:cat>',new,flags=re.S)
  new=re.sub(r'<c:val>.*?</c:val>',f'<c:val><c:numRef><c:f>Sheet1!${col}$2:${col}${end}</c:f><c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="{n}"/>{points(vals)}</c:numCache></c:numRef></c:val>',new,flags=re.S)
  chart=chart.replace(old,new,1)
 sheet=z[sheetname].decode().replace('A1:D5',f'A1:D{blank}').replace('activeCell="A5" sqref="A5:B5"',f'activeCell="A{blank}" sqref="A{blank}:B{blank}"')
 appended=''
 for i in range(5,end+1):
  j=i-2;appended+=f'<row r="{i}" spans="1:4" x14ac:dyDescent="0.2"><c r="A{i}" s="1" t="s"><v>{i+1}</v></c><c r="B{i}" s="1"><v>{actual[j]}</v></c><c r="C{i}" s="1"><v>{plan[j]}</v></c></row>'
 sheet=sheet.replace('<row r="5" spans="1:4" x14ac:dyDescent="0.2"/>',appended+f'<row r="{blank}" spans="1:4" x14ac:dyDescent="0.2"/>')
 strings=z[stringsname].decode().replace('count="6" uniqueCount="6"',f'count="{n+3}" uniqueCount="{n+3}"').replace('</sst>',''.join(f'<si><t>{s}</t></si>' for s in cats[3:])+'</sst>')
 z[sheetname]=sheet.encode();z[stringsname]=strings.encode();z[tablename]=z[tablename].replace(b'ref="A1:C4"',f'ref="A1:C{end}"'.encode())
 o[bookname]=pack(z);o[chartname]=chart.encode();return pack(o)
# 100/101-row standalone witness does not authorize product support.
held_blob(extended_rows(100));held_blob(extended_rows(101))
assert h(p.read_bytes())==h(baseline) and h(three.read_bytes())==h(template)
assert sum(x['status']=='held' for x in cases)==93 and sum(x['status']=='verified' for x in cases)==9
(out/'cases.json').write_text(json.dumps(cases))
print('Prepared',len(cases),'exact synthetic variants; no original edits')
