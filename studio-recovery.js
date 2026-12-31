// Working state is tab-scoped; uploaded file bytes stay in this browser's IndexedDB.
const StudioRecovery=(()=>{
 const snapshotKey='chartform-working-session';let session;
 try{session=sessionStorage.getItem('chartform-recovery-id');if(!session){session=crypto.randomUUID();sessionStorage.setItem('chartform-recovery-id',session)}}catch{session='fallback'}
 let connection;
 // Open the local database for file recovery separately from the lightweight tab snapshot.
 function open(){
  if(connection)return connection;
  connection=new Promise((resolve,reject)=>{
   if(typeof indexedDB==='undefined'){reject(Error('Browser file recovery is unavailable'));return}
   const request=indexedDB.open('chartform-recovery',2);
   request.onupgradeneeded=()=>{const db=request.result,store=db.objectStoreNames.contains('files')?request.transaction.objectStore('files'):db.createObjectStore('files',{keyPath:'key'});if(!store.indexNames.contains('session'))store.createIndex('session','session')};
   request.onerror=()=>reject(request.error||Error('Could not open file recovery'));
   request.onsuccess=()=>{request.result.onversionchange=()=>request.result.close();resolve(request.result)};
  });return connection;
 }
 // Wrap storage operations so callers can wait for completion or handle failure.
 // An IndexedDB request can succeed before its transaction finishes. The transaction boundary determines whether a write is durable.
 async function transaction(mode,run){
  const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction('files',mode);let result;
   try{const request=run(tx.objectStore('files'));if(request)request.onsuccess=()=>{result=request.result}}catch(error){reject(error);return}
   tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Could not save file recovery'));
  });
 }
 return {
  field(snapshot,key,legacy){return snapshot?snapshot[key]??null:legacy},
  projectVersions(projects,record){
   const previous=projects.find(item=>item.id===record.id);
   if(!previous&&projects.length>=20)throw Error('The library has 20 projects. Export this project as JSON or save under an existing name');
   const clone=value=>JSON.parse(JSON.stringify(value));
   const changed=previous&&JSON.stringify(previous.project)!==JSON.stringify(record.project);
   const versions=(changed?[{savedAt:previous.savedAt,project:previous.project},...(previous.versions||[])]:previous?.versions||[]).filter(item=>item?.project&&Array.isArray(item.project.rows)).slice(0,4);
   return [{...clone(record),versions:clone(versions)},...projects.filter(item=>item.id!==record.id)];
  },
  readSession(){try{const value=JSON.parse(sessionStorage.getItem(snapshotKey));return value?.version===1?value:null}catch{return null}},
  writeSession(value){try{sessionStorage.setItem(snapshotKey,JSON.stringify({...value,version:1}));return true}catch{return false}},
  saveFile(path,file){return transaction('readwrite',store=>store.put({key:session+'\0'+path,session,path,name:file.name,type:file.type,lastModified:file.lastModified,blob:file}))},
  removeFile(path){return transaction('readwrite',store=>store.delete(session+'\0'+path))},
  async file(path){if(typeof path!=='string'||!path)return null;const key=session+'\0'+path,record=await transaction('readonly',store=>store.get(key));return record?.key===key&&record.session===session&&record.path===path?record:null},
  async files(){return (await transaction('readonly',store=>store.index('session').getAll(session)))}
 };
})();
