// Pure in-memory OOXML patch regression. Python stdlib provides a test-only
// DOM adapter for Node; browser production uses the standard DOMParser.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{spawnSync}=require('node:child_process');
const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/qv8AAAAASUVORK5CYII=';
const script=`import sys,json,io,xml.etree.ElementTree as E
try:
 parser=E.iterparse(io.BytesIO(sys.stdin.buffer.read()),events=('start','end','start-ns'))
 scopes={}; stack=[]; pending={}
 for event,el in parser:
  if event=='start-ns': pending[el[0]]=el[1]
  elif event=='start':
   scope={**(stack[-1] if stack else {}),**pending}; pending={}; scopes[id(el)]=scope; stack.append(scope)
  elif event=='end': stack.pop()
 root=parser.root
 def conv(el):
  return {'namespaces':scopes[id(el)],'tag':el.tag,'attributes':dict(el.attrib),'text':el.text or '','tail':el.tail or '','children':[conv(c) for c in list(el)]}
 print(json.dumps(conv(root),ensure_ascii=False))
except Exception as e:
 print(json.dumps({'error':str(e)}))`;
function split(name){const m=name.match(/^\{([^}]+)\}(.*)$/);return m?{namespaceURI:m[1],localName:m[2]}:{namespaceURI:null,localName:name}}
class Node{constructor(data){Object.assign(this,split(data.tag));this.tagName=this.localName;this.namespaces=data.namespaces;this.attributes=Object.entries(data.attributes).map(([name,value])=>({...split(name),value}));this.children=data.children.map(child=>new Node(child));this._text=data.text;this._tail=data.tail;for(const c of this.children)c.parentElement=this}lookupNamespaceURI(prefix){return this.namespaces[prefix]??null}getAttribute(key){return this.attributes.find(a=>a.namespaceURI===null&&a.localName===key)?.value??null}get textContent(){return this._text+this.children.map(c=>c.textContent+c._tail).join('')}getElementsByTagNameNS(ns,name){return this.children.flatMap(c=>[...(c.localName===name&&(ns==='*'||c.namespaceURI===ns)?[c]:[]),...c.getElementsByTagNameNS(ns,name)])}getElementsByTagName(name){return this.getElementsByTagNameNS('*',name)}}
global.DOMParser=class{parseFromString(xml){const result=spawnSync('python3',['-c',script],{input:xml,encoding:'utf8',maxBuffer:16*1024*1024});if(result.error)throw result.error;const data=JSON.parse(result.stdout);if(data.error)return {getElementsByTagName:()=>[{}],getElementsByTagNameNS:()=>[{}]};const root=new Node(data);return {documentElement:root,getElementsByTagName:name=>[...(root.localName===name?[root]:[]),...root.getElementsByTagName(name)],getElementsByTagNameNS:(ns,name)=>[...(root.localName===name&&(ns==='*'||root.namespaceURI===ns)?[root]:[]),...root.getElementsByTagNameNS(ns,name)]}}};
