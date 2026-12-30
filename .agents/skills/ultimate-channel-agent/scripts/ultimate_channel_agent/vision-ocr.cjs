// Both language packs and the WASM engine must be local. No CDN fallback.
const fs=require('node:fs'),path=require('node:path');
const root=process.argv[2],pkg=n=>require(path.join(root,'node_modules',n));
const {createWorker}=pkg('tesseract.js');
(async()=>{
  const langs=['fas','eng'],dir=path.join(root,'models');
  fs.mkdirSync(dir,{recursive:true});
  for(const lang of langs){
    const info=pkg('@tesseract.js-data/'+lang),name=lang+'.traineddata.gz';
    if(!info.gzip) throw Error('Expected compressed language pack');
    fs.copyFileSync(path.join(info.langPath,name),path.join(dir,name));
  }
  const worker=await createWorker(langs,1,{langPath:dir,cacheMethod:'none',gzip:true,logger:()=>{}});
  try {
    await worker.setParameters({tessedit_pageseg_mode:'11'});
    for(const file of JSON.parse(fs.readFileSync(0,'utf8'))){
      try { console.log(JSON.stringify((await worker.recognize(fs.readFileSync(file))).data.text)) }
      catch {console.log('null')}
    }
  } finally {await worker.terminate()}
})().catch(()=>process.exitCode=1);
