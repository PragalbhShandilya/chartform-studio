// Hold uploaded tables in the worker so parsing and grouping do not block the editor.
const files = new Map();
const maxRows = 250000;
const maxColumns = 120;
const maxCells = 4000000;
const asText = value => String(value ?? '').trim();
const columnKey = value => asText(value).toLowerCase();
const rowOrder = new Intl.Collator(undefined, { numeric: true });

// Respect quoted delimiters and line breaks when splitting spreadsheet text.
// A comma inside a quoted field belongs to the value. Splitting each line on commas would shift the remaining columns.
function csvRows(text) {
 const rows = [];
 let row = [], field = '', quoted = false;
 text = text.replace(/^\uFEFF/, '');
 for (let i = 0; i <= text.length; i++) {
  const char = text[i];
  if (char === '"' && quoted && text[i + 1] === '"') { field += '"'; i++; }
  else if (char === '"' && (quoted || field === '')) quoted = !quoted;
  else if (!quoted && (char === ',' || char === '\r' || char === '\n' || char === undefined)) {
   row.push(field);
   field = '';
   if (char !== ',') {
    if (row.some(value => value !== '')) rows.push(row);
    row = [];
    if (rows.length > maxRows + 1) throw Error('This CSV exceeds 250,000 data rows.');
    if (char === '\r' && text[i + 1] === '\n') i++;
   }
  } else if (char !== undefined) field += char;
 }
 if (quoted) throw Error('Close the quoted field in the CSV.');
 return rows;
}

function makeTable(source, name, records) {
 if (records.length < 2) throw Error('Add a header and at least one data row.');
 const columns = records[0].map((value, i) => asText(value) || 'Column ' + (i + 1));
 if (columns.length > maxColumns) throw Error('This table exceeds 120 columns.');
 if (records.length - 1 > maxRows) throw Error('This table exceeds 250,000 rows.');
 if (new Set(columns.map(columnKey)).size !== columns.length) throw Error('Column names must be unique.');
 const rows = records.slice(1).filter(row => row.some(value => asText(value) !== ''));
 if (!rows.length) throw Error('This table has no data rows.');
 if (rows.some(row => row.slice(columns.length).some(value => asText(value) !== ''))) {
  throw Error('Add a header for every populated column.');
 }
 return { source, name, columns, rows };
}

// Keep calendar dates as timezone-independent labels while numeric measures stay raw.
function excelCalendarFormat(format){
 if(typeof format!=='string'||/\[(?:h+|m+|s+)\]/i.test(format))return false;
 const tokens=format.replace(/"[^"]*"/g,'').replace(/\\./g,'').replace(/\[[^\]]*\]/g,'');
 return XLSX.SSF.is_date(format)&&(/[yd]|m{3,}/i.test(tokens)||/m/i.test(tokens)&&!/[hs]/i.test(tokens));
}
// Convert workbook cells into the same representation used by CSV imports.
// Excel may store a calendar date as a number. Inspect its formatting before treating a serial value as a measurement.
function normalizeExcelSheet(sheet,workbook,sheetName){
 let unavailable=0,dateCount=0;
 const dates1904=Boolean(workbook.Workbook?.WBProps?.date1904),formats=new Map();
 for(const address of Object.keys(sheet)){
  if(address.startsWith('!'))continue;
  const cell=sheet[address];if(!cell||typeof cell!=='object')continue;
  if(cell.f&&(cell.t==='z'||cell.t==='e'||cell.v===undefined||cell.v===null)){
   unavailable++;cell.t='s';cell.v='';cell.w='';continue;
  }
  if(cell.t!=='n'||!Number.isFinite(cell.v))continue;
  if(!formats.has(cell.z))formats.set(cell.z,excelCalendarFormat(cell.z));
  if(!formats.get(cell.z))continue;
  const parts=XLSX.SSF.parse_date_code(cell.v,{date1904:dates1904});if(!parts)continue;
  const clock=parts.H||parts.M||parts.S||parts.u;
  cell.v=XLSX.SSF.format(clock?'yyyy-mm-dd"T"hh:mm:ss.000':'yyyy-mm-dd',cell.v,{date1904:dates1904});cell.t='s';cell.z='General';delete cell.w;dateCount++;
 }
 const notices=[];
 if(unavailable)notices.push(sheetName+': '+unavailable+' formula '+(unavailable===1?'result is':'results are')+' unavailable; recalculate and save the workbook before importing. These cells are treated as blank');
 return {notices,dateCount};
}
async function readTables(file, path) {
 if (/\.csv$/i.test(file.name)) {
  return [{...makeTable(path, path, csvRows(await file.text())),presenterVisible:true}];
 }
 if (!/\.xlsx?$/i.test(file.name)) throw Error('Choose CSV, XLSX, or XLS files.');
 if (typeof XLSX === 'undefined') {
  try { importScripts('./vendor/xlsx.full.min.js?v=0.20.3'); }
  catch { throw Error('Could not load the Excel reader from this site. Try again or upload CSV.'); }
 }
 const workbook = XLSX.read(await file.arrayBuffer(), { sheetRows: maxRows + 2,cellNF:true,cellFormula:true,sheetStubs:true });
 const tables = [], skipped = [];
 for (const [sheetIndex,sheetName] of workbook.SheetNames.entries()) {
  const sheet = workbook.Sheets[sheetName];
  // Presenter must not surface a hidden or unverified worksheet. The
  // general Datasets bin retains its existing import/editor behavior.
  const meta=workbook.Workbook?.Sheets?.[sheetIndex];
  const presenterVisible=meta?.name===sheetName&&meta.Hidden===0;
  if (!sheet['!ref']) continue;
  const range = XLSX.utils.decode_range(sheet['!fullref'] || sheet['!ref']);
  if (range.e.r - range.s.r > maxRows || range.e.c - range.s.c >= maxColumns ||
      (range.e.r - range.s.r + 1) * (range.e.c - range.s.c + 1) > maxCells) {
   skipped.push(sheetName + ': exceeds sheet limits');
   continue;
  }
  const normalized=normalizeExcelSheet(sheet,workbook,sheetName);
  const records = XLSX.utils.sheet_to_json(sheet, { header: 1, raw:true, defval: '', blankrows: false });
  if (records.length < 2) continue;
  try { tables.push({...makeTable(path, path + ' · ' + sheetName, records),notices:normalized.notices,dateCount:normalized.dateCount,presenterVisible}); }
  catch (error) { skipped.push(sheetName + ': ' + error.message); }
 }
 if (!tables.length) throw Error(skipped.join('; ') || 'No worksheets with headers and data were found.');
 tables.skipped = skipped;
 return tables;
}

function findColumn(table, name) {
 return table.columns.findIndex(column => columnKey(column) === columnKey(name));
}
// Parse measures separately from category labels.
function numericValue(value) {
 if (typeof value === 'number') return Number.isFinite(value) ? value : null;
 const text = asText(value);
 if (!text) return null;
 const number = Number(/^[+-]?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text) ? text.replaceAll(',', '') : text);
 return Number.isFinite(number) ? number : null;
}
function accumulate(groups, category, value) {
 if (!category || value === null) return;
 const entry = groups.get(category) || { sum: 0, correction: 0, count: 0, min: value, max: value };
 const next=entry.sum+value;
 entry.correction+=Math.abs(entry.sum)>=Math.abs(value)?entry.sum-next+value:value-next+entry.sum;
 entry.sum=next;
 entry.count++;
 entry.min = Math.min(entry.min, value);
 entry.max = Math.max(entry.max, value);
 groups.set(category, entry);
}
function summarizeGroups(groups, operation) {
 return new Map(Array.from(groups, ([key, value]) => [
  key, operation === 'average' ? (value.sum+value.correction) / value.count : operation === 'count' ? value.count : operation === 'sum' ? value.sum+value.correction : value[operation],
 ]));
}
// Apply the requested grouping and aggregation to the selected tables.
function runQuery({ operation, measure, group, join, compare, limit, tableSources, countRows }) {
 let tables = Array.from(files.values()).flat();
 if(tableSources!==undefined){
  if(!Array.isArray(tableSources)||!tableSources.length)throw Error('Choose at least one available source table.');
  const seen=new Set();tables=[];
  for(const source of tableSources){
   if(typeof source?.path!=='string'||!Number.isInteger(source.table)||source.table<0)throw Error('Choose an available source table.');
   const table=files.get(source.path)?.[source.table];if(!table)throw Error('A selected source table is unavailable. Add the file again.');
   const key=JSON.stringify([source.path,source.table]);if(!seen.has(key)){seen.add(key);tables.push(table)}
  }
 }
 const rowCount=operation==='count'&&(typeof countRows==='boolean'?countRows:!measure||/^rows?$/i.test(measure));
 const suitable = table => findColumn(table, group) >= 0 &&
  (rowCount || findColumn(table, measure) >= 0);
 let results = [], sources = [], usedTables = [], unmatched = 0;
 const audit={countRows:rowCount,inputRows:0,usedRows:0,missingMeasure:0,missingGroup:0,unmatched:0,operation,measure,group,join:join||null,compare:Boolean(compare)};
 function contribute(groups,category,value){
  if(!category){audit.missingGroup++;return}
  if(value===null){audit.missingMeasure++;return}
  audit.usedRows++;accumulate(groups,category,value);
 }
 const counts=groups=>new Map([...groups].map(([key,value])=>[key,value.count]));
 if (join) {
  if (operation === 'count') throw Error('For a join, name a numeric measure to sum, average, minimize, or maximize.');
  const facts = tables.filter(table => findColumn(table, measure) >= 0 && findColumn(table, join) >= 0);
  const lookup = tables.filter(table => findColumn(table, group) >= 0 && findColumn(table, join) >= 0);
  const pairs = facts.flatMap(left => lookup.filter(right => right !== left).map(right => [left, right]));
  let right, factTables;
  if(compare){
   const eligibleLookups=[...new Set(pairs.map(pair=>pair[1]))];
   if(eligibleLookups.length!==1)throw Error('Choose one lookup table for the joined comparison.');
   right=eligibleLookups[0];
   factTables=pairs.map(pair=>pair[0]);
   if(factTables.length<2||factTables.length>8)throw Error('A joined comparison requires 2–8 data tables and one lookup table.');
  }else{
   if(pairs.length!==1)throw Error('A join needs one matching pair of tables. Keep only the two sources you want to join.');
   const [left,lookupTable]=pairs[0];
   right=lookupTable;
   factTables=[left];
  }
  const rightJoin=findColumn(right,join),groupIndex=findColumn(right,group);
  const categories = new Map();
  for (const row of right.rows) {
   const key = asText(row[rightJoin]);
   if (!key) continue;
   if (categories.has(key)) throw Error('The lookup column “' + join + '” contains a duplicate key: ' + key);
   categories.set(key, asText(row[groupIndex]));
  }
  for(const left of factTables){
   const grouped=new Map();
   const leftJoin=findColumn(left,join),measureIndex=findColumn(left,measure);
   audit.inputRows+=left.rows.length;
   for(const row of left.rows){
    const key=asText(row[leftJoin]);
    if(!categories.has(key)){unmatched++;continue;}
    contribute(grouped,categories.get(key),numericValue(row[measureIndex]));
   }
   results.push({name:compare?left.name:measure,values:summarizeGroups(grouped,operation),counts:counts(grouped)});
  }
  usedTables=[...factTables,right];
  sources=usedTables.map(table=>table.name);

 } else {
  const eligible = tables.filter(suitable);
  if (!eligible.length) throw Error('No loaded table has those column names. Ask “dataset columns” to see available fields.');
  if (compare && (eligible.length < 2 || eligible.length > 8)) throw Error('Side-by-side comparison requires 2–8 matching tables.');
  usedTables=eligible;
  sources = eligible.map(table => table.name);
  const combined = new Map();
  for (const table of eligible) {
   const categoryIndex = findColumn(table, group), valueIndex = findColumn(table, measure);
   const grouped = compare ? new Map() : combined;
   audit.inputRows+=table.rows.length;
   for (const row of table.rows) {
    contribute(grouped, asText(row[categoryIndex]), operation === 'count' ? rowCount?1:asText(row[valueIndex])?1:null : numericValue(row[valueIndex]));
   }
   if (compare) results.push({ name: table.name, values: summarizeGroups(grouped, operation), counts:counts(grouped) });
  }
  if (!compare) results = [{ name: operation === 'count' ? rowCount?'Row count':measure+' count' : measure, values: summarizeGroups(combined, operation), counts:counts(combined) }];
 }
 const categories = [...new Set(results.flatMap(result => [...result.values.keys()]))];
 if (!categories.length) throw Error('No matching rows contained usable values for this request.');
 const order = key => Math.max(...results.map(result => result.values.get(key) ?? -Infinity));
 if (limit) categories.sort((a, b) => order(b) - order(a) || rowOrder.compare(a, b));
 else categories.sort(rowOrder.compare);
 if (!limit && categories.length > 500) throw Error('This request has more than 500 categories. Add “top 50” or choose a broader group.');
 const rows = categories.slice(0, limit || 500).map(key => [key, ...results.map(result => result.values.get(key) ?? null)]);
 if (rows.some(row => row.slice(1).some(value => value !== null && (!Number.isFinite(value) || Math.abs(value) > 1e100)))) {
  throw Error('The result contains values outside Chartform’s supported range.');
 }
 audit.unmatched=unmatched;
 audit.columns=[group,...results.map(result=>result.name)];
 audit.groups=rows.map(row=>[row[0],...results.map(result=>result.counts.get(row[0])||0)]);
 audit.sources=sources;
 const refs=new Map([...files].flatMap(([path,list])=>list.map((table,index)=>[table,{path,table:index}])));
 const sourceTables=usedTables.map(table=>refs.get(table));
 return { headers: [group, ...results.map(result => result.name)], rows, sources, sourceTables, unmatched, omitted: categories.length - rows.length, audit };
}

// Convert each sort value once. Keep the original text for mixed columns
// where a number compared with a label uses locale-aware natural order.
function sortViewRows(rows, indices, column, descending) {
 const direction = descending ? -1 : 1;
 const numbers = new Float64Array(rows.length);
 for (const index of indices) {
  const value = asText(rows[index][column]);
  numbers[index] = value ? Number(value) : NaN;
 }
 indices.sort((a, b) => {
  if (Number.isFinite(numbers[a]) && Number.isFinite(numbers[b])) {
   return (numbers[a] - numbers[b]) * direction || a - b;
  }
  const left = asText(rows[a][column]), right = asText(rows[b][column]);
  if (!left || !right) return left ? -1 : right ? 1 : a - b;
  return rowOrder.compare(left, right) * direction || a - b;
 });
}

// Uploaded tables are immutable. Retain only the last filtered/sorted order
// across page changes, bounded to 250,000 integer positions (1 MB).
let lastView = null;
function viewOrder(table, search, column, descending) {
 if (lastView?.table === table && lastView.search === search &&
     lastView.column === column && lastView.descending === descending) {
  return lastView.indices;
 }
 const indices = [];
 table.rows.forEach((row, index) => {
  if (!search || row.some(value => String(value ?? '').toLocaleLowerCase().includes(search))) indices.push(index);
 });
 if (column !== null) sortViewRows(table.rows, indices, column, descending);
 lastView = {table, search, column, descending, indices: Uint32Array.from(indices)};
 return lastView.indices;
}

function viewPage(table, request) {
 const start = Math.max(0, request.start || 0);
 const search = String(request.search ?? '').trim().toLocaleLowerCase();
 const column = request.sortColumn;
 const sorted = Number.isInteger(column) && column >= 0 && column < table.columns.length;
 const total = table.rows.length;
 // Natural order needs no index, even when opening the last page.
 if (!search && !sorted) {
  const rows = table.rows.slice(start, start + 200);
  return {columns:table.columns, rows, rowNumbers:rows.map((_, i) => start + i + 1), count:total, total};
 }
 const order = viewOrder(table, search, sorted ? column : null, Boolean(request.sortDescending));
 const page = Array.from(order.subarray(start, start + 200));
 return {columns:table.columns, rows:page.map(i => table.rows[i]), rowNumbers:page.map(i => i + 1), count:order.length, total};
}

self.onmessage = async ({ data }) => {
 const { id, action, path, file, request } = data;
 try {
  let result;
  if (action === 'load') {
   if (file.size > 25 * 1024 * 1024) throw Error('This file is larger than 25 MB.');
   const tables = await readTables(file,path);
   const next = [...files.entries()].filter(([key]) => key !== path).flatMap(([, value]) => value).concat(tables);
   const cells = next.reduce((sum, table) => sum + table.rows.length * table.columns.length, 0);
   if (cells > maxCells) throw Error('The dataset bin is full (4 million loaded cells). Remove a file first.');
   if (lastView?.table.source === path) lastView = null;
   files.set(path, tables);
   result = { tables: tables.map(({ name, columns, rows,notices,dateCount,presenterVisible }) => ({ name, columns, count: rows.length,notices:notices||[],dateCount:dateCount||0,presenterVisible:presenterVisible===true })), skipped: tables.skipped };
  } else if (action === 'remove') {
   if (lastView?.table.source === path) lastView = null;
   files.delete(path);
  } else if (action === 'view') {
   const table=files.get(path)?.[request.table || 0];
   if(!table)throw Error('This dataset is unavailable.');
   result = viewPage(table, request);
  } else if (action === 'aiContext') {
   const selected=Array.isArray(request.tables)?request.tables.slice(0,6):[];
   const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).length;
   const limit=Math.max(4096,Math.min(90000,Number(request.maxBytes)||90000));
   result=[];
   for(const [position,ref] of selected.entries()){
    const table=files.get(ref.path)?.[ref.table||0];
    if(!table)throw Error('An uploaded table is no longer available. Upload it again.');
    const columns=table.columns.slice(0,32);
    if(columns.some(name=>name.length>120))throw Error('Shorten uploaded column names to 120 characters before using them with AI.');
    const item={id:'dataset-'+position,name:table.name.slice(0,240),columns,rows:[],rowCount:table.rows.length,complete:false};
    if(request.metadataOnly!==true&&table.columns.length<=32&&table.rows.length<=500){
     const rows=table.rows.map(row=>columns.map((_,i)=>row[i]??null));
     const valid=rows.every(row=>row.every(cell=>cell===null||typeof cell==='boolean'||typeof cell==='number'&&Number.isFinite(cell)||typeof cell==='string'&&cell.length<=1000));
     const complete={...item,rows,complete:true};
     if(valid&&bytes([...result,complete])<=limit)Object.assign(item,complete);
    }
    result.push(item);
   }
  } else if (action === 'query') result = runQuery(request);
  self.postMessage({ id, result });
 } catch (error) {
  self.postMessage({ id, error: error.message || 'Dataset processing failed.' });
 }
};
