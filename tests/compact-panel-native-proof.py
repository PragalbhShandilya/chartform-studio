# Independent actual exported PowerPoint/embedded workbook graph and cache proof.
import sys, zipfile, io, re, json, xml.etree.ElementTree as E
from pathlib import PurePosixPath
NS={'c':'http://schemas.openxmlformats.org/drawingml/2006/chart','a':'http://schemas.openxmlformats.org/drawingml/2006/main','s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships','p':'http://schemas.openxmlformats.org/package/2006/relationships'}
def local(z,p):return E.fromstring(z.read(p))
def x(t,expr):return t.find(expr,NS)
def text(t,expr):return t.findtext(expr,default='',namespaces=NS)
def read(blob):
 with zipfile.ZipFile(io.BytesIO(blob)) as z:
  assert z.testzip() is None
  names=sorted((x for x in z.namelist() if re.fullmatch(r'ppt/charts/chart\d+\.xml',x)),key=lambda n:int(re.search(r'chart(\d+)',n)[1]))
  output=[]
  for name in names:
   chart=local(z,name);title=''.join(n.text or '' for n in chart.findall('./c:chart/c:title//a:t',NS));series=chart.findall('.//c:ser',NS)
   assert len(series)==1,(name,len(series))
   s=series[0];refs=x(s,'c:cat');assert refs is not None and len(refs)==1
   category=refs[0];metric=x(s,'c:val/c:numRef');assert metric is not None
   if category.tag=='{'+NS['c']+'}multiLvlStrRef':
    assert len(category.findall('c:multiLvlStrCache/c:lvl',NS))==1
    points='c:multiLvlStrCache/c:lvl/c:pt';count='c:multiLvlStrCache/c:ptCount'
   elif category.tag=='{'+NS['c']+'}strRef':
    points='c:strCache/c:pt';count='c:strCache/c:ptCount'
   else:raise AssertionError((title,category.tag))
   cats=[(int(p.get('idx')),text(p,'c:v')) for p in category.findall(points,NS)];nums=[(int(p.get('idx')),text(p,'c:v')) for p in metric.findall('c:numCache/c:pt',NS)]
   assert len(cats)==len(nums)==int(x(category,count).get('val'))==int(x(metric,'c:numCache/c:ptCount').get('val'))
   assert [i for i,_ in cats]==[i for i,_ in nums]==list(range(len(cats)))
   n=len(cats)+1
   assert text(category,'c:f')==f'Sheet1!$A$2:$A${n}';assert text(metric,'c:f')==f'Sheet1!$B$2:$B${n}'
   ext=x(chart,'c:externalData');assert ext is not None
   rid=ext.get('{'+NS['r']+'}id');rels=local(z,'ppt/charts/_rels/'+PurePosixPath(name).name+'.rels')
   r=[v for v in rels if v.get('Id')==rid];assert len(r)==1 and r[0].get('TargetMode') is None
   target=r[0].get('Target');assert re.fullmatch(r'\.\./embeddings/[^/]+\.xlsx',target)
   with zipfile.ZipFile(io.BytesIO(z.read('ppt/'+target[3:]))) as book:
    assert book.testzip() is None
    sheet=local(book,'xl/worksheets/sheet1.xml');ss=local(book,'xl/sharedStrings.xml')
    strings=[''.join(t.text or '' for t in si.findall('.//s:t',NS)) for si in ss.findall('s:si',NS)]
    assert x(sheet,'s:dimension').get('ref')==f'A1:B{n}'
    rows=sheet.findall('s:sheetData/s:row',NS);assert [r.get('r') for r in rows]==list(map(str,range(1,n+1)))
    table=[]
    for i,row in enumerate(rows,1):
     cells=row.findall('s:c',NS);assert [c.get('r') for c in cells]==[f'A{i}',f'B{i}']
     a,b=cells
     if i==1:
      assert a.get('t') in ('inlineStr','s') and b.get('t')=='s',(title,a.attrib,b.attrib);av=text(a,'s:is/s:t') if a.get('t')=='inlineStr' else strings[int(text(a,'s:v'))];bv=strings[int(text(b,'s:v'))]
     else:
      assert a.get('t')=='s' and b.get('t') in (None,'n');av=strings[int(text(a,'s:v'))];bv=text(b,'s:v')
     table.append([av,bv])
    assert table[1:]==[[c[1],v[1]] for c,v in zip(cats,nums)]
   colors=[]
   for p in s.findall('c:dPt',NS):
    color=x(p,'.//a:srgbClr');assert color is not None
    colors.append([int(x(p,'c:idx').get('val')),color.get('val').lower()])
   output.append({'title':title,'cats':[v for _,v in cats],'values':[v for _,v in nums],'table':table,'colors':colors,'strings':strings,'book':target})
  return output
if __name__=='__main__':print(json.dumps(read(sys.stdin.buffer.read())))
