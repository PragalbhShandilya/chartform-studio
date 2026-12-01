// Working state is tab-scoped; uploaded file bytes stay in this browser's IndexedDB.
const StudioRecovery=(()=>{
 const snapshotKey='chartform-working-session';let session;
 try{session=sessionStorage.getItem('chartform-recovery-id');if(!session){session=crypto.randomUUID();sessionStorage.setItem('chartform-recovery-id',session)}}catch{session='fallback'}
 let connection;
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
 async function transaction(mode,run){
  const db=await open();return new Promise((resolve,reject)=>{
   const tx=db.transaction('files',mode);let result;
   try{const request=run(tx.objectStore('files'));if(request)request.onsuccess=()=>{result=request.result}}catch(error){reject(error);return}
   tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Could not save file recovery'));
  });
 }
 return {
  readSession(){try{const value=JSON.parse(sessionStorage.getItem(snapshotKey));return value?.version===1?value:null}catch{return null}},
  writeSession(value){try{sessionStorage.setItem(snapshotKey,JSON.stringify({...value,version:1}));return true}catch{return false}},
  saveFile(path,file){return transaction('readwrite',store=>store.put({key:session+'\0'+path,session,path,name:file.name,type:file.type,lastModified:file.lastModified,blob:file}))},
  removeFile(path){return transaction('readwrite',store=>store.delete(session+'\0'+path))},
  async files(){return (await transaction('readonly',store=>store.index('session').getAll(session)))}
 };
})();
