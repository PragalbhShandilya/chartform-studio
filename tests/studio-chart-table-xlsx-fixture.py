"""Synthetic strict local Workbook variants for the mounted pair refresh tests."""
import sys
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

out = Path(sys.argv[1])
S = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
P = "http://schemas.openxmlformats.org/package/2006/relationships"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
T = "http://schemas.openxmlformats.org/package/2006/content-types"
def txt(c, v): return f'<c r="{c}" t="inlineStr"><is><t>{v}</t></is></c>'
def num(c, v, style=""): return f'<c r="{c}"{style}><v>{v}</v></c>'
def rel(i, kind, target): return f'<Relationship Id="rId{i}" Type="{R}/{kind}" Target="{target}"/>'
def over(file, kind): return f'<Override PartName="/xl/{file}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.{kind}+xml"/>'
def create(kind):
    style = kind == "nonGeneral"
    values = [("Mar", "-3.25"), ("Jan", "10.5"), ("Feb", "0")]
    if kind == "noop": values = [("Mar", "0"), ("Jan", "15"), ("Feb", "-2")]
    if kind == "missing": values.pop()
    with ZipFile(out / f"{kind}.xlsx", "w", ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", f'<Types xmlns="{T}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+over("workbook.xml","sheet.main")+over("worksheets/sheet1.xml","worksheet")+over("worksheets/sheet2.xml","worksheet")+(over("styles.xml","styles") if style else "")+"</Types>")
        z.writestr("_rels/.rels", f'<Relationships xmlns="{P}">'+rel(1,"officeDocument","xl/workbook.xml")+"</Relationships>")
        hidden = ' state="hidden"' if kind == "hidden" else ""
        z.writestr("xl/workbook.xml", f'<workbook xmlns="{S}" xmlns:r="{R}"><workbookPr date1904="0"/><sheets><sheet name="Other visible" sheetId="1" r:id="rId1"/><sheet name="Monthly" sheetId="7" r:id="rId2"{hidden}/></sheets><calcPr calcId="191029"/></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels", f'<Relationships xmlns="{P}">'+rel(1,"worksheet","worksheets/sheet1.xml")+rel(2,"worksheet","worksheets/sheet1.xml" if kind=="alias" else "worksheets/sheet2.xml")+(rel(3,"styles","styles.xml") if style else "")+"</Relationships>")
        z.writestr("xl/worksheets/sheet1.xml",f'<worksheet xmlns="{S}"><dimension ref="A1:B2"/><sheetData><row r="1">'+txt("A1","Other")+txt("B1","Private")+'</row><row r="2">'+txt("A2","Private sibling")+num("B2","777")+"</row></sheetData></worksheet>")
        if style:
            z.writestr("xl/styles.xml",f'<styleSheet xmlns="{S}"><cellStyleXfs count="1"><xf numFmtId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" xfId="0"/><xf numFmtId="2" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>')
        row = '<row r="1">'+txt("A1","Category")+txt("B1","Private")+txt("C1","Cost")+"</row>"
        for i,(key,val) in enumerate(values,2):
            metric = f'<c r="C{i}"><f>1+2</f><v>{val}</v></c>' if kind=="formula" and i==2 else num(f"C{i}",val,' s="1"' if style else "")
            control="OTHER BYTES" if kind=="other" else "PRIVATE CONTROL"
            row += f'<row r="{i}">'+txt(f"A{i}",key)+txt(f"B{i}",control)+metric+"</row>"
        z.writestr("xl/worksheets/sheet2.xml",f'<worksheet xmlns="{S}"><dimension ref="A1:C{len(values)+1}"/><sheetData>{row}</sheetData></worksheet>')

for kind in ("fresh","other","noop","missing","formula","nonGeneral","hidden","alias"):
    create(kind)
