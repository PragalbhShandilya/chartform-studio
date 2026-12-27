// Shared, bounded arithmetic interpreter for editable metric formulas.
const MetricFormulas=(()=>{
 const functions=new Set(['SUM','AVG','AVERAGE','MIN','MAX','COUNT','FIRST','LAST','PREVIOUS','MEDIAN','ABS']);
 const finite=value=>typeof value==='number'&&Number.isFinite(value);
 // Parse the supported arithmetic grammar without executing user input as JavaScript.
 // Parse the formula as a small language. A column name inside brackets represents data, never executable JavaScript.
 function compile(source,headers){
  if(typeof source!=='string'||!source.trim()||source.length>1000)throw Error('Enter a formula of up to 1,000 characters.');
  const tokens=[];let position=0;
  while(position<source.length){const rest=source.slice(position);if(/^\s/.test(rest)){position++;continue;}let match;
   if(rest[0]==='['){let name='',i=1,closed=false;for(;i<rest.length;i++){if(rest[i]===']'){if(rest[i+1]===']'){name+=']';i++;continue;}closed=true;i++;break;}name+=rest[i];}if(!closed)throw Error('Close the column reference with ].');tokens.push({type:'column',value:name});position+=i;}
   else if((match=rest.match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i))){const value=Number(match[0]);if(!finite(value))throw Error('Use finite numbers.');tokens.push({type:'number',value});position+=match[0].length;}
   else if((match=rest.match(/^[a-z]+/i))){tokens.push({type:'function',value:match[0].toUpperCase()});position+=match[0].length;}
   else if('−–—×÷'.includes(rest[0])){tokens.push({type:({'−':'-','–':'-','—':'-','×':'*','÷':'/'})[rest[0]]});position++;}
   else if('+-*/()'.includes(rest[0])){tokens.push({type:rest[0]});position++;}
   else throw Error('Use numbers, [column names], +, −, ×, / and supported functions.');
   if(tokens.length>256)throw Error('This formula is too long.');
  }
  let cursor=0,nodes=0;const references=new Map(),take=type=>tokens[cursor]?.type===type?(cursor++,true):false;
  function node(value){if(++nodes>128)throw Error('Simplify this formula.');return value;}
  function expression(min=0,depth=0){if(depth>24)throw Error('This formula is nested too deeply.');let left;const token=tokens[cursor++];if(!token)throw Error('Complete the formula.');
   if(token.type==='number')left=node({type:'number',value:token.value});
   else if(token.type==='column'){const key=token.value.trim().toLowerCase(),matches=headers.slice(1).map((name,i)=>({name,index:i+1})).filter(item=>item.name.trim().toLowerCase()===key);if(matches.length!==1)throw Error('Choose a unique numeric column named '+token.value+'.');const ref=matches[0];references.set(ref.index,ref.name);left=node({type:'column',index:ref.index});}
   else if(token.type==='+'||token.type==='-')left=node({type:'unary',op:token.type,child:expression(3,depth+1)});
   else if(token.type==='('){left=expression(0,depth+1);if(!take(')'))throw Error('Close the parenthesis.');}
   else if(token.type==='function'){if(!functions.has(token.value))throw Error('Use SUM, AVG, MIN, MAX, COUNT, FIRST, LAST, PREVIOUS, MEDIAN or ABS.');if(!take('('))throw Error('Add ( after '+token.value+'.');const child=expression(0,depth+1);if(!take(')'))throw Error('Close the '+token.value+' function.');left=node({type:'function',name:token.value,child});}
   else throw Error('Add a number, column or calculation here.');
   while(cursor<tokens.length){const op=tokens[cursor].type,precedence=['+','-'].includes(op)?1:['*','/'].includes(op)?2:0;if(!precedence||precedence<min)break;cursor++;left=node({type:'binary',op,left,right:expression(precedence+1,depth+1)});}return left;
  }
  const ast=expression();if(cursor!==tokens.length)throw Error('Check the operators and parentheses.');
  function vector(value){return value.type==='column'||value.type==='unary'&&vector(value.child)||value.type==='binary'&&(vector(value.left)||vector(value.right))||value.type==='function'&&value.name==='ABS'&&vector(value.child);}
  if(vector(ast))throw Error('Use SUM or another aggregation around column values.');
  return {ast,references:[...references].map(([index,name])=>({index,name}))};
 }
 // Optional explicit unit/period declarations for decision-grade formulas.
 // Unit names are opaque, exact labels; there is no implicit conversion.
 function dimensions(plan,declarations,{percent=false}={}){
  if(!Array.isArray(declarations)||declarations.length>8)throw Error('Formula units need an explicit column declaration list.');
  const units=new Map();
  for(const item of declarations){
   if(!item||typeof item.column!=='string'||!item.column.trim()||typeof item.unit!=='string'||typeof item.period!=='string'||item.unit.length>100||item.period.length>100||item.unit!==item.unit.trim()||item.period!==item.period.trim()||units.has(item.column))throw Error('Formula unit declarations must be unique and explicit.');
   units.set(item.column,item);
  }
  const periods=new Set(),byIndex=new Map();
  for(const ref of plan.references){
   const field=units.get(ref.name);if(!field)throw Error('Confirm the unit and period of '+ref.name+'.');
   if(field.period)periods.add(field.period);
   byIndex.set(ref.index,new Map(field.unit?[[field.unit,1]]:[]));
  }
  if(periods.size>1)throw Error('Formula columns use different reporting periods. Align the periods first.');
  const same=(a,b)=>a.size===b.size&&[...a].every(([key,value])=>b.get(key)===value);
  const combine=(a,b,sign)=>{const result=new Map(a);for(const [key,value] of b){const next=(result.get(key)||0)+sign*value;if(next)result.set(key,next);else result.delete(key)}return result};
  function visit(ast){
   if(ast.type==='number')return new Map();
   if(ast.type==='column')return byIndex.get(ast.index);
   if(ast.type==='unary')return visit(ast.child);
   if(ast.type==='function'){const child=visit(ast.child);return ast.name==='COUNT'?new Map([['count',1]]):child;}
   const a=visit(ast.left),b=visit(ast.right);
   if(ast.op==='+'||ast.op==='-'){if(!same(a,b))throw Error('Cannot add or subtract incompatible formula units.');return a;}
   return combine(a,b,ast.op==='*'?1:-1);
  }
  const result=visit(plan.ast),unit=[...result].sort(([a],[b])=>a.localeCompare(b)).map(([name,power])=>({name,power}));
  if(percent&&!(unit.length===0||unit.length===1&&unit[0].name==='%'&&unit[0].power===1))throw Error('A percentage formula must be dimensionless or explicitly use percent units.');
  return {unit,period:[...periods][0]??null};
 }
 // Floating-point addition can lose small contributions beside very large values. Preserve the rounding correction while accumulating.
 function stableSum(values){let sum=0,correction=0;for(const value of values){const next=sum+value;correction+=Math.abs(sum)>=Math.abs(value)?sum-next+value:value-next+sum;sum=next;}const result=sum+correction;return finite(result)?result:null;}
 function calculate(plan,rows,{completeRows=true,formulaUnits,percent=false}={}){
  const dimensional=formulaUnits===undefined?null:dimensions(plan,formulaUnits,{percent});
  const invalidRows=new Set();
  const mask=rows.map(row=>plan.references.every(ref=>finite(row?.[ref.index]))),used=mask.filter(Boolean).length;
  const arithmetic=(op,a,b)=>{if(!finite(a)||!finite(b)||op==='/'&&b===0)return null;const value=op==='+'?a+b:op==='-'?a-b:op==='*'?a*b:a/b;return finite(value)?value:null;};
  const map=(value,fn)=>Array.isArray(value)?value.map(fn):fn(value);
  function run(ast){
   if(ast.type==='number')return ast.value;
   if(ast.type==='column')return rows.map((row,i)=>(!completeRows||mask[i])&&finite(row?.[ast.index])?row[ast.index]:null);
   if(ast.type==='unary')return map(run(ast.child),value=>finite(value)?ast.op==='-'?-value:value:null);
   if(ast.type==='binary'){const a=run(ast.left),b=run(ast.right);return Array.isArray(a)||Array.isArray(b)?rows.map((_,i)=>{const left=Array.isArray(a)?a[i]:a,right=Array.isArray(b)?b[i]:b,value=arithmetic(ast.op,left,right);if(finite(left)&&finite(right)&&value===null)invalidRows.add(i);return value}):arithmetic(ast.op,a,b);}
   const raw=run(ast.child);if(ast.name==='ABS')return map(raw,value=>finite(value)?Math.abs(value):null);
   const ordered=Array.isArray(raw)?raw:[raw],values=ordered.filter(finite);
   if(ast.name==='COUNT')return values.length;if(ast.name==='FIRST')return finite(ordered[0])?ordered[0]:null;if(ast.name==='LAST')return finite(ordered.at(-1))?ordered.at(-1):null;if(ast.name==='PREVIOUS')return finite(ordered.at(-2))?ordered.at(-2):null;if(!values.length)return null;
   if(ast.name==='SUM'){
    const total=stableSum(values);
    if(total!==null)return total;
    const scale=values.reduce((max,value)=>Math.max(max,Math.abs(value)),0);
    const normalized=stableSum(values.map(value=>value/scale));
    const restored=normalized===null?null:normalized*scale;
    return finite(restored)?restored:null;
   }
   if(ast.name==='MIN')return values.reduce((min,value)=>Math.min(min,value),Infinity);if(ast.name==='MAX')return values.reduce((max,value)=>Math.max(max,value),-Infinity);
   if(ast.name==='MEDIAN'){const sorted=[...values].sort((a,b)=>a-b),middle=Math.floor(sorted.length/2);return sorted.length%2?sorted[middle]:sorted[middle-1]/2+sorted[middle]/2;}
   const scale=values.reduce((max,value)=>Math.max(max,Math.abs(value)),0);return scale?stableSum(values.map(v=>v/scale))/values.length*scale:0;
  }
  const {ast}=plan;
  const hasBase=ast.type==='binary'&&ast.op==='/'&&ast.right.type==='function'&&ast.right.name==='SUM'&&ast.right.child.type==='column';
  const base=hasBase?run(ast.right):undefined;
  const value=hasBase?arithmetic('/',run(ast.left),base):run(ast);
  // A declared-unit formula cannot silently exclude invalid intermediate
  // arithmetic from one cohort while another aggregation uses those rows.
  if(dimensional&&invalidRows.size)throw Error('Invalid arithmetic in '+invalidRows.size+' source row(s), such as division by zero or overflow. Review those rows.');
  return {value:finite(value)?value:null,base,used,total:rows.length,references:plan.references,completeRows,invalidRows:invalidRows.size,...(dimensional?{dimensions:dimensional}:{})};
 }
 // Compute the parsed expression with supplied values and handle invalid results.
 function evaluate(source,project,options){try{return {...calculate(compile(source,project.headers),project.rows,options),error:null};}catch(error){return {value:null,used:0,total:project.rows.length,references:[],error:error.message};}}
 const reference=name=>'['+String(name).replaceAll(']',']]')+']';
 // Keep precision outside the expression so column names can contain a pipe.
 function mapTextBindings(body,replace){
  return body.replace(/\{\{=((?:\[(?:[^\]\r\n]|\]\])*\]|(?!\}\})[^\r\n])*?)(\}\}|(?=\r?$))/gm,(token,source,closed)=>{
   const [,formula,digits]=source.match(/^([\s\S]*?)(?:\|\s*(\d+)\s*)?$/);
   const decimals=digits===undefined?undefined:Number(digits);
   return replace(closed&&(decimals===undefined||decimals<=8)?formula.trim():null,decimals,token);
  });
 }
 return {compile,calculate,evaluate,dimensions,reference,mapTextBindings};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=MetricFormulas;
