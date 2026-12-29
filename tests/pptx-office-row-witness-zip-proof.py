from pathlib import Path
import zipfile,io,re,hashlib,json,xml.etree.ElementTree as E
import sys
digest=lambda b:hashlib.sha256(b).hexdigest()
assert len(sys.argv)==5, 'Supply exact count, baseline, actual Download A and actual Download B'
count=int(sys.argv[1]);assert count in [4,5]
files=list(map(Path,sys.argv[2:]))
expected=[[4,5,6],[4,5,4],[4,5,5]]
expected=[x+([7] if count==4 else [7,0]) for x in expected];plan_values=[5]*4+([-2] if count==5 else [])
last=count+1
periods=['Baseline','Cycle A','Cycle B']
C={'c':'http://schemas.openxmlformats.org/drawingml/2006/chart'};S={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
chartName='ppt/charts/chart1.xml';bookName='ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx';slideName='ppt/slides/slide1.xml';sheetName='xl/worksheets/sheet1.xml'
def members(z):return {n:z.read(n) for n in z.namelist() if not n.endswith('/')}
def series_raw(xml,idx):
 matches=[x.group() for x in re.finditer(rb'<c:ser>.*?</c:ser>',xml,re.S) if re.search(rb'<c:idx val="'+str(idx).encode()+rb'"/>',x.group())];assert len(matches)==1;return matches[0]
def cell_raw(xml,addr):
 matches=re.findall(rb'<c\b[^>]*\br="'+addr.encode()+rb'"[^>]*>.*?</c>',xml,re.S);assert len(matches)==1;return matches[0]
outer=[];inner=[];plan_hashes=[]
for pos,f in enumerate(files):
 blob=f.read_bytes()
 with zipfile.ZipFile(io.BytesIO(blob)) as z:
  assert z.testzip() is None
  om=members(z);outer.append(om)
  for name,data in om.items():
   if name.endswith(('.xml','.rels')):E.fromstring(data)
  c=E.fromstring(om[chartName])
  actual,plan=c.findall('.//c:ser',C)
  values=lambda s:[int(v.text) for v in s.findall('c:val/c:numRef/c:numCache/c:pt/c:v',C)]
  assert values(actual)==expected[pos] and values(plan)==plan_values
  assert actual.findtext('c:val/c:numRef/c:f',namespaces=C)==f'Sheet1!$B$2:$B${last}'
  assert plan.findtext('c:val/c:numRef/c:f',namespaces=C)==f'Sheet1!$C$2:$C${last}'
  with zipfile.ZipFile(io.BytesIO(om[bookName])) as w:
   assert w.testzip() is None
   im=members(w);inner.append(im)
   for name,data in im.items():
    if name.endswith(('.xml','.rels')):E.fromstring(data)
   cells={x.attrib['r']:x.findtext('s:v',namespaces=S) for x in E.fromstring(im[sheetName]).findall('.//s:c',S)}
   assert [int(cells['B'+str(i)]) for i in range(2,last+1)]==expected[pos]
   assert [int(cells['C'+str(i)]) for i in range(2,last+1)]==plan_values
   pl={'seriesSHA256':digest(series_raw(om[chartName],1)),'cells':[{'address':'C'+str(i),'sha256':digest(cell_raw(im[sheetName],'C'+str(i)))} for i in range(2,last+1)]};plan_hashes.append(pl)
  callout=f'Actual — Mar: {expected[pos][2]} % ({periods[pos]})'.encode()
  assert callout in om[slideName] and b'Same-slide unrelated control' in om[slideName] and b'Separate unrelated control' in om['ppt/slides/slide2.xml']
  print(f.name,digest(blob),expected[pos],plan_hashes[-1]['seriesSHA256'])
for i in [1,2]:
 a,b=outer[i-1],outer[i];aa,bb=inner[i-1],inner[i]
 assert a.keys()==b.keys() and aa.keys()==bb.keys()
 changed={k for k in a if a[k]!=b[k]};changed_inner={k for k in aa if aa[k]!=bb[k]}
 assert changed=={chartName,bookName,slideName} and changed_inner=={sheetName}
 assert len(a)-len(changed)==28 and len(aa)-len(changed_inner)==11
 old=expected[i-1][2];new=expected[i][2]
 old_series=series_raw(a[chartName],0);new_series=series_raw(b[chartName],0)
 old_value=f'<c:pt idx="2"><c:v>{old}</c:v></c:pt>'.encode();new_value=f'<c:pt idx="2"><c:v>{new}</c:v></c:pt>'.encode()
 assert old_series.count(old_value)==1
 expected_series=old_series.replace(old_value,new_value,1);assert expected_series==new_series
 assert a[chartName].replace(old_series,expected_series,1)==b[chartName]
 old_cell=cell_raw(aa[sheetName],'B4');new_cell=cell_raw(bb[sheetName],'B4')
 expected_cell=old_cell.replace(f'<v>{old}</v>'.encode(),f'<v>{new}</v>'.encode(),1);assert expected_cell==new_cell
 assert aa[sheetName].replace(old_cell,expected_cell,1)==bb[sheetName]
 old_callout=f'Actual — Mar: {old} % ({periods[i-1]})'.encode();new_callout=f'Actual — Mar: {new} % ({periods[i]})'.encode()
 assert a[slideName].count(old_callout)==1 and a[slideName].replace(old_callout,new_callout,1)==b[slideName]
 assert plan_hashes[i]==plan_hashes[i-1]
 assert aa['xl/styles.xml']==bb['xl/styles.xml'] and aa['xl/tables/table1.xml']==bb['xl/tables/table1.xml']
 print('Preserved Office styles',digest(aa['xl/styles.xml']),'Table',digest(aa['xl/tables/table1.xml']))
 print('PASS cycle',i,'exact lexical B4/cache point and body text only, 28 outer/11 inner untouched, Plan SHA/cells stable')
assert [x[2]-x[1] for x in expected]==[1,-1,0]
print('PASS independent ZIP/XML/cell/cache/Plan/control chain. No desktop presentation or Edit Data test claimed.')
