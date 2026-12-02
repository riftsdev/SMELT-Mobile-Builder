const ENGINE=function engine(){
 const te=new TextEncoder(),td=new TextDecoder('utf-8',{fatal:true}),ok=(b,s)=>{if(!b)throw Error(s)},norm=s=>s.normalize('NFC').toLowerCase(),table=Array.from({length:256},(_,n)=>{for(let j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0});
 const crc=(b,c=0xffffffff)=>{for(const x of b)c=(c>>>8)^table[(c^x)&255];return c>>>0};
 function read(b){
  const d=new DataView(b.buffer,b.byteOffset,b.byteLength),s=o=>d.getUint16(o,true),l=o=>d.getUint32(o,true);
  let e=-1;for(let i=b.length-22;i>=Math.max(0,b.length-65557);i--)if(l(i)===0x06054b50&&i+22+s(i+20)===b.length){e=i;break}
  ok(e>=0,'ZIP inválido.');const n=s(e+10),start=l(e+16),end=start+l(e+12);ok(!s(e+4)&&!s(e+6)&&s(e+8)===n&&n>0&&n<=2500&&end===e,'ZIP64, dividido ou com arquivos demais não suportado.');
  const out=[],seen=new Set();let p=start,total=0;
  for(let i=0;i<n;i++){
   ok(p+46<=end&&l(p)===0x02014b50,'Diretório ZIP inválido.');const flags=s(p+8),method=s(p+10),cs=l(p+20),us=l(p+24),nl=s(p+28),el=s(p+30),cl=s(p+32),off=l(p+42),attr=l(p+38),made=s(p+4);
   ok(p+46+nl+el+cl<=end&&nl>0&&!(flags&0x2041)&&[0,8].includes(method)&&!s(p+34)&&cs!==0xffffffff&&us!==0xffffffff,'Entrada ZIP não suportada.');
   const raw=b.subarray(p+46,p+46+nl),name=td.decode(raw),dir=name.endsWith('/'),path=(dir?name.slice(0,-1):name).split('/');
   ok(name.length<=500&&!/[\x00-\x1f\\:]/.test(name)&&path.every(x=>x&&x!=='.'&&x!=='..')&&((attr>>>16)&0xf000)!==0xa000&&!seen.has(norm(name)),'Caminho inseguro ou duplicado no ZIP.');seen.add(norm(name));
   ok(off+30<=start&&l(off)===0x04034b50&&s(off+8)===method&&s(off+6)===flags&&s(off+26)===nl&&off+30+nl<=start&&raw.every((x,j)=>b[off+30+j]===x),'Cabeçalho ZIP inválido.');
   const ds=off+30+s(off+26)+s(off+28);ok(ds+cs<=start&&(method!==0||cs===us)&&(!dir||!us),'Tamanho ZIP inválido.');
   total+=us;ok(total<=160*1048576,'ZIP expandido muito grande.');
   out.push({name,dir,method,cs,us,crc:l(p+16),data:b.subarray(ds,ds+cs),attr,made,time:s(p+12),date:s(p+14)});p+=46+nl+el+cl
  }ok(p===end,'Diretório ZIP incompleto.');return out
 }
 function stored(name,data){const b=typeof data==='string'?te.encode(data):data;return {name,dir:false,method:0,cs:b.length,us:b.length,crc:(crc(b)^0xffffffff)>>>0,data:b,attr:0x81a40000,made:0x0314,time:0,date:33}}
 function write(entries){
  let offset=0,csize=0;const body=[],central=[],seen=new Set(),w16=(d,o,x)=>d.setUint16(o,x,true),w32=(d,o,x)=>d.setUint32(o,x,true);
  for(const e of entries){ok(!seen.has(norm(e.name)),'Caminho duplicado: '+e.name);seen.add(norm(e.name));const n=te.encode(e.name),lh=new Uint8Array(30+n.length),ch=new Uint8Array(46+n.length),l=new DataView(lh.buffer),c=new DataView(ch.buffer);
   w32(l,0,0x04034b50);w16(l,4,20);w16(l,6,0x800);w16(l,8,e.method);w16(l,10,e.time);w16(l,12,e.date);w32(l,14,e.crc);w32(l,18,e.cs);w32(l,22,e.us);w16(l,26,n.length);lh.set(n,30);
   w32(c,0,0x02014b50);w16(c,4,e.made||0x0314);w16(c,6,20);w16(c,8,0x800);w16(c,10,e.method);w16(c,12,e.time);w16(c,14,e.date);w32(c,16,e.crc);w32(c,20,e.cs);w32(c,24,e.us);w16(c,28,n.length);w32(c,38,e.attr);w32(c,42,offset);ch.set(n,46);
   body.push(lh,e.data);central.push(ch);offset+=lh.length+e.cs;csize+=ch.length
  }ok(entries.length<65535&&offset+csize<0xffffffff,'IPA grande demais.');const e=new Uint8Array(22),v=new DataView(e.buffer);w32(v,0,0x06054b50);w16(v,8,entries.length);w16(v,10,entries.length);w32(v,12,csize);w32(v,16,offset);return [...body,...central,e]
 }
 async function verify(e){let stream=new Blob([e.data]).stream();if(e.method===8){try{stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))}catch{throw Error('Navegador sem suporte a ZIP compactado. Use HTML ou ZIP sem compressão.')}}const r=stream.getReader();let n=0,c=0xffffffff;while(true){const {done,value}=await r.read();if(done)break;n+=value.length;if(n>e.us){await r.cancel();throw Error('Tamanho divergente: '+e.name)}c=crc(value,c)}ok(n===e.us&&((c^0xffffffff)>>>0)===e.crc,'Arquivo corrompido: '+e.name)}
 function source(entries){const allowed=/\.(html?|css|js|mjs|json|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|otf|glb|gltf|bin|obj|mtl|ktx2?|wasm|mp3|wav|ogg|mp4|webm|txt|atlas|data|basis|dds|xml|csv)$/i;const files=entries.filter(e=>!e.dir&&!e.name.split('/').some(s=>s.startsWith('.')||s==='__MACOSX'));let prefix='';if(!files.some(e=>e.name==='index.html')&&files.length&&files.every(e=>e.name.includes('/')&&e.name.split('/')[0]===files[0].name.split('/')[0]))prefix=files[0].name.split('/')[0]+'/';const out=files.map(e=>({...e,name:e.name.slice(prefix.length),attr:0x81a40000,made:0x0314})).filter(e=>allowed.test(e.name));ok(out.some(e=>e.name==='index.html'),'O ZIP precisa de index.html na raiz ou em uma única pasta.');ok(out.length<=2000&&out.reduce((n,e)=>n+e.us,0)<=128*1048576,'Projeto expandido acima do limite.');ok(!out.some(e=>['cordova.js','cordova_plugins.js'].includes(norm(e.name))),'Remova cordova.js e cordova_plugins.js do projeto.');return out}
 return {read,stored,write,verify,source,ok}
};(function apkBuilder(){
 const Z=ENGINE(),$=id=>document.getElementById(id),status=t=>$('apkStatus').textContent=t,enc=new TextEncoder();
 const cat=(...parts)=>{const n=parts.reduce((s,p)=>s+p.length,0),b=new Uint8Array(n);let i=0;for(const p of parts){b.set(p,i);i+=p.length}return b};
 const one=n=>new Uint8Array([n]),u32=n=>{const b=new Uint8Array(4);new DataView(b.buffer).setUint32(0,n,true);return b},u64=n=>cat(u32(n),u32(0)),lp=b=>cat(u32(b.length),b),sha=async b=>new Uint8Array(await crypto.subtle.digest('SHA-256',b)),hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join(''),fromHex=s=>Uint8Array.from(s.match(/../g),x=>parseInt(x,16));
 const algorithm={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'};
 const der=(t,...parts)=>{const b=cat(...parts);let length;if(b.length<128)length=one(b.length);else{let n=b.length,a=[];while(n){a.unshift(n&255);n>>>=8}length=new Uint8Array([0x80|a.length,...a])}return cat(one(t),length,b)};
 async function certificate(keys,spki){
  const alg=fromHex('300d06092a864886f70d01010b0500'),dn=der(0x30,der(0x31,der(0x30,fromHex('0603550403'),der(0x0c,enc.encode('SMELT Local Test')))));
  const serial=crypto.getRandomValues(new Uint8Array(16));serial[0]=(serial[0]&127)||1;
  const date=d=>d.toISOString().replace(/[-:T]/g,'').replace(/\.\d{3}Z$/,'Z');
  const validity=der(0x30,der(0x18,enc.encode(date(new Date(Date.now()-86400000)))),der(0x18,enc.encode(date(new Date(Date.now()+3650*86400000)))));
  const tbs=der(0x30,der(0xa0,der(0x02,one(2))),der(0x02,serial),alg,dn,validity,dn,spki);
  const sig=new Uint8Array(await crypto.subtle.sign(algorithm.name,keys.privateKey,tbs));Z.ok(await crypto.subtle.verify(algorithm.name,keys.publicKey,sig,tbs),'Falha na assinatura do certificado.');
  return der(0x30,tbs,alg,der(0x03,one(0),sig))
 }
 async function unpack(e){let stream=new Blob([e.data]).stream();if(e.method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));const b=new Uint8Array(await new Response(stream).arrayBuffer());Z.ok(b.length===e.us,'Recurso nativo inválido.');return b}
 function aligned(entries){
  const body=[],central=[];let offset=0,csize=0;const seen=new Set(),w16=(d,o,x)=>d.setUint16(o,x,true),w32=(d,o,x)=>d.setUint32(o,x,true);
  for(const e of entries){
   const name=e.name.normalize('NFC').toLowerCase();Z.ok(!seen.has(name),'Caminho duplicado: '+e.name);seen.add(name);
   const n=enc.encode(e.name),pad=e.method===0?(4-((offset+30+n.length)%4))%4:0,extra=pad?4+pad:0,lh=new Uint8Array(30+n.length+extra),ch=new Uint8Array(46+n.length),l=new DataView(lh.buffer),c=new DataView(ch.buffer);
   w32(l,0,0x04034b50);w16(l,4,20);w16(l,6,0x800);w16(l,8,e.method);w16(l,10,e.time);w16(l,12,e.date);w32(l,14,e.crc);w32(l,18,e.cs);w32(l,22,e.us);w16(l,26,n.length);w16(l,28,extra);lh.set(n,30);if(extra){w16(l,30+n.length,0xffff);w16(l,32+n.length,pad)}
   w32(c,0,0x02014b50);w16(c,4,e.made||0x0314);w16(c,6,20);w16(c,8,0x800);w16(c,10,e.method);w16(c,12,e.time);w16(c,14,e.date);w32(c,16,e.crc);w32(c,20,e.cs);w32(c,24,e.us);w16(c,28,n.length);w32(c,38,e.attr);w32(c,42,offset);ch.set(n,46);body.push(lh,e.data);central.push(ch);offset+=lh.length+e.cs;csize+=ch.length
  }
  const end=new Uint8Array(22),v=new DataView(end.buffer);w32(v,0,0x06054b50);w16(v,8,entries.length);w16(v,10,entries.length);w32(v,12,csize);w32(v,16,offset);return {body:new Blob(body),central:new Blob(central),end,offset}
 }
 async function digest(sections){
  const hashes=[];for(const section of sections){for(let i=0;i<section.size;i+=1048576){const b=new Uint8Array(await section.slice(i,i+1048576).arrayBuffer());hashes.push(await sha(cat(one(0xa5),u32(b.length),b)))}}
  return sha(cat(one(0x5a),u32(hashes.length),...hashes))
 }
 async function sign(entries,id){
  const zip=aligned(entries),d=await digest([zip.body,zip.central,new Blob([zip.end])]);status('Gerando chave local e assinatura APK v2...');
  const {keys,spki,cert}=await signingIdentity(id),alg=u32(0x0103);$('apkKeyFingerprint').textContent='SHA-256 do certificado: '+hex(await sha(cert));
  const signed=cat(lp(lp(cat(alg,lp(d)))),lp(lp(cert)),lp(new Uint8Array()));
  const sig=new Uint8Array(await crypto.subtle.sign(algorithm.name,keys.privateKey,signed));Z.ok(await crypto.subtle.verify(algorithm.name,keys.publicKey,sig,signed),'Assinatura não passou na verificação local.');
  const signer=cat(lp(signed),lp(lp(cat(alg,lp(sig)))),lp(spki)),value=lp(lp(signer)),pair=cat(u64(value.length+4),u32(0x7109871a),value),size=pair.length+24,block=cat(u64(size),pair,u64(size),enc.encode('APK Sig Block 42'));
  const finalEnd=zip.end.slice();new DataView(finalEnd.buffer).setUint32(16,zip.offset+block.length,true);
  return new Blob([zip.body,block,zip.central,finalEnd],{type:'application/vnd.android.package-archive'})
 }
 function manifest(b,name,id,version,build){
  const d=new DataView(b.buffer,b.byteOffset,b.byteLength),s=o=>d.getUint16(o,true),l=o=>d.getUint32(o,true);Z.ok(s(0)===3&&s(2)===8&&s(8)===1&&s(10)===28&&!l(20)&&!l(24)&&!l(32),'Manifesto base inesperado.');
  const oldSize=l(12),n=l(16),start=8+l(28),strings=[];for(let i=0;i<n;i++){const off=start+l(36+4*i),len=s(off);Z.ok(len<32768,'String inválida.');strings.push(new TextDecoder('utf-16le').decode(b.subarray(off+2,off+2+len*2)))}
  Z.ok(strings.includes('com.smelt.demo')&&strings.includes('com.smelt.demo.MainActivity'),'Manifesto não corresponde à base.');
  const items=strings.map(x=>x==='com.smelt.demo'||['.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION','.androidx-startup','.fileprovider'].some(y=>x==='com.smelt.demo'+y)?id+x.slice('com.smelt.demo'.length):x==='1.0'?version:x);const labelIndex=items.length;items.push(name);
  const offsets=[],parts=[];let size=0;for(const x of items){const q=new Uint8Array(2+x.length*2+2),v=new DataView(q.buffer);v.setUint16(0,x.length,true);for(let j=0;j<x.length;j++)v.setUint16(2+j*2,x.charCodeAt(j),true);offsets.push(u32(size));parts.push(q);size+=q.length}
  const data=cat(...parts,new Uint8Array((4-size%4)%4)),head=b.slice(8,36),h=new DataView(head.buffer);h.setUint32(4,28+4*items.length+data.length,true);h.setUint32(8,items.length,true);h.setUint32(20,28+4*items.length,true);
  const rest=b.slice(8+oldSize),v=new DataView(rest.buffer);let p=0;
  while(p<rest.length){const type=v.getUint16(p,true),sz=v.getUint32(p+4,true);Z.ok(sz>=8&&p+sz<=rest.length,'Manifesto inválido.');if(type===0x102){const tag=strings[v.getUint32(p+20,true)],ast=v.getUint16(p+24,true),asz=v.getUint16(p+26,true),cnt=v.getUint16(p+28,true);for(let i=0;i<cnt;i++){const a=p+16+ast+i*asz,key=strings[v.getUint32(a+4,true)];if((tag==='application'||tag==='activity')&&key==='label'){v.setUint32(a+8,labelIndex,true);v.setUint8(a+15,3);v.setUint32(a+16,labelIndex,true)}if(tag==='manifest'&&key==='versionCode')v.setUint32(a+16,build,true)}}p+=sz}
  const out=cat(b.slice(0,8),head,...offsets,data,rest);new DataView(out.buffer).setUint32(4,out.length,true);return out
 }
 function resources(b,id){const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let p=v.getUint16(2,true),found=false;while(p<b.length){const type=v.getUint16(p,true),sz=v.getUint32(p+4,true);Z.ok(sz>=8&&p+sz<=b.length,'Tabela de recursos inválida.');if(type===0x200){const old=new TextDecoder('utf-16le').decode(b.subarray(p+12,p+268)).split('\0')[0];if(old==='com.smelt.demo'){b.fill(0,p+12,p+268);for(let i=0;i<id.length;i++)v.setUint16(p+12+i*2,id.charCodeAt(i),true);found=true}}p+=sz}Z.ok(found,'Pacote de recursos inesperado.');return b}
 const signingIdentity=(function keyFunctions(){
 let keyBackupURL=null;
 const mode=$('apkKeyMode');
 mode.onchange=()=>{$('apkKeyFields').hidden=mode.value==='temporary';$('apkKeyImport').hidden=mode.value!=='import'};
 const encode=b=>{let out='';for(let i=0;i<b.length;i+=4096)out+=String.fromCharCode(...b.subarray(i,i+4096));return btoa(out)};
 const decode=(s,max)=>{Z.ok(typeof s==='string'&&s.length<=Math.ceil(max/3)*4+4&&/^[A-Za-z0-9+/]+={0,2}$/.test(s),'Backup inválido.');const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));Z.ok(b.length<=max,'Backup inválido.');return b};
 async function derive(password,salt){const material=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
 return async function signingIdentity(id){
  const mode=$('apkKeyMode').value||'temporary',password=$('apkKeyPassword').value;
  if(mode==='temporary'){const keys=await crypto.subtle.generateKey(algorithm,false,['sign','verify']),spki=new Uint8Array(await crypto.subtle.exportKey('spki',keys.publicKey));return {keys,spki,cert:await certificate(keys,spki)}}
  Z.ok(password.length>=12&&password.length<=200,'Use uma senha de backup com 12 a 200 caracteres.');
  const aad=enc.encode('SMELT-KEY-V1:'+id);
  if(mode==='new'){
   const keys=await crypto.subtle.generateKey(algorithm,true,['sign','verify']),spki=new Uint8Array(await crypto.subtle.exportKey('spki',keys.publicKey)),cert=await certificate(keys,spki),pkcs8=new Uint8Array(await crypto.subtle.exportKey('pkcs8',keys.privateKey));
   const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
   try{const payload=enc.encode(JSON.stringify({private:encode(pkcs8),public:encode(spki),certificate:encode(cert)})),cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},await derive(password,salt),payload));payload.fill(0);
   const backup=new Blob([JSON.stringify({format:'smelt-key-v1',appId:id,salt:encode(salt),iv:encode(iv),cipher:encode(cipher)})],{type:'application/octet-stream'});
   if(keyBackupURL)URL.revokeObjectURL(keyBackupURL);keyBackupURL=URL.createObjectURL(backup);const a=$('apkKeyBackup');a.href=keyBackupURL;a.download=id+'.smeltkey';a.hidden=false;
   return {keys,spki,cert}
   }finally{pkcs8.fill(0)}
  }
  Z.ok(mode==='import','Modo de assinatura inválido.');const f=$('apkKeyFile').files[0];Z.ok(f&&f.size<=16384,'Selecione o backup .smeltkey correto.');
  try{const data=JSON.parse(await f.text());Z.ok(data.format==='smelt-key-v1'&&data.appId===id,'Backup pertence a outro identificador.');const salt=decode(data.salt,16),iv=decode(data.iv,12);Z.ok(salt.length===16&&iv.length===12,'Backup inválido.');
   const plain=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:aad},await derive(password,salt),decode(data.cipher,12288)));
   try{const obj=JSON.parse(new TextDecoder().decode(plain)),spki=decode(obj.public,1024),cert=decode(obj.certificate,4096),pk=decode(obj.private,4096);try{
    const privateKey=await crypto.subtle.importKey('pkcs8',pk,algorithm,false,['sign']),publicKey=await crypto.subtle.importKey('spki',spki,algorithm,false,['verify']);return {keys:{privateKey,publicKey},spki,cert}
   }finally{pk.fill(0)}}finally{plain.fill(0)}
  }catch{throw Error('Backup inválido, senha incorreta ou identificador diferente.')}
 }
})();
 const createIcons=async function icons(){
 const f=$('apkIcon').files[0];if(!f)return [];
 Z.ok(f.size<=4*1048576,'Ícone acima de 4 MiB.');const bytes=new Uint8Array(await f.arrayBuffer());Z.ok(bytes.length>=24&&[137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x),'Use PNG válido.');
 const v=new DataView(bytes.buffer),w=v.getUint32(16),h=v.getUint32(20);Z.ok(w===h&&w>=128&&w<=2048,'O ícone deve ser quadrado, de 128 a 2048 pixels.');
 const url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));try{const image=await new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('Não foi possível ler o ícone.'));i.src=url});const result=[];for(const [density,size] of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]]){for(const [file,n] of [['ic_launcher',size],['ic_launcher_round',size],['ic_launcher_foreground',Math.round(size*2.25)]]){const canvas=document.createElement('canvas');canvas.width=canvas.height=n;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,n,n);if(file!=='ic_launcher_foreground'){ctx.fillStyle='#101316';ctx.fillRect(0,0,n,n);ctx.drawImage(image,0,0,n,n)}else{const inset=Math.round(n*.19);ctx.drawImage(image,inset,inset,n-2*inset,n-2*inset)}const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));Z.ok(png,'Erro ao gerar ícone.');result.push(Z.stored('res/mipmap-'+density+'-v4/'+file+'.png',new Uint8Array(await png.arrayBuffer())))}}return result}finally{URL.revokeObjectURL(url)}
};
 const baseHash='61a28dfa36011c2f600a61accfbeb73f2f56bf056706cd22b8f589bc1a806d25';let base=null,busy=false,output=null;
 async function setBase(b){Z.ok(b.length<=8*1048576&&hex(await sha(b))===baseHash,'Base APK incorreta.');const e=Z.read(b);Z.ok(e.some(x=>x.name==='AndroidManifest.xml')&&e.some(x=>x.name==='resources.arsc'),'APK base inválido.');base=e;$('apkBaseState').textContent='Base oficial verificada.';$('apkBaseManual').open=false;$('apkBuild').disabled=busy}
 $('apkBase').onchange=async()=>{const f=$('apkBase').files[0];if(!f)return;try{Z.ok(f.size<=8*1048576,'Base muito grande.');await setBase(new Uint8Array(await f.arrayBuffer()))}catch(e){status(e.message)}};
 (async()=>{try{const r=await fetch('/native-builder/base.apk');if(r.ok){await setBase(new Uint8Array(await r.arrayBuffer()));return}}catch{}if(!base){$('apkBaseState').textContent='Selecione SMELT-Base-Android.apk.';$('apkBaseManual').open=true}})();
 $('apkForm').onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;$('apkBuild').disabled=true;$('apkDownload').hidden=true;if(output){URL.revokeObjectURL(output);output=null}
 try{
  Z.ok(base,'Selecione a base Android.');const f=$('apkSource').files[0],name=$('apkName').value.trim(),id=$('apkId').value.trim(),version=$('apkVersion').value.trim(),build=Number($('apkCode').value);
  Z.ok(f&&f.size>0&&f.size<=32*1048576,'Selecione HTML ou ZIP de até 32 MiB.');Z.ok(/^[\p{L}\p{N} _().-]{1,50}$/u.test(name)&&id.length<=100&&/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*){2,5}$/.test(id)&&/^\d{1,5}(?:\.\d{1,5}){0,2}$/.test(version)&&Number.isInteger(build)&&build>=1&&build<=2100000000,'Dados do aplicativo inválidos.');
  status('Validando projeto...');const b=new Uint8Array(await f.arrayBuffer());let assets;if(/\.html$/i.test(f.name)){Z.ok(/<(?:!doctype|html|head|body|script|div|canvas|meta|title)\b/i.test(new TextDecoder().decode(b.slice(0,8192))),'HTML inválido.');assets=[Z.stored('index.html',b)]}else if(/\.zip$/i.test(f.name)){assets=Z.source(Z.read(b));let i=0;for(const a of assets){await Z.verify(a);if(++i%20===0)status('Validando '+i+' / '+assets.length+' arquivos')}}else throw Error('Formato inválido.');
  const pub='assets/public/',fixed=base.filter(x=>!['AndroidManifest.xml','resources.arsc','assets/capacitor.config.json'].includes(x.name)&&!/^META-INF\/(?:MANIFEST\.MF|[^/]+\.(?:SF|RSA|DSA|EC))$/i.test(x.name)&&(!x.name.startsWith(pub)||[pub,pub+'cordova.js',pub+'cordova_plugins.js'].includes(x.name)));
  status('Personalizando aplicativo Android...');
  const m=manifest(await unpack(base.find(x=>x.name==='AndroidManifest.xml')),name,id,version,build),r=resources(await unpack(base.find(x=>x.name==='resources.arsc')),id);
  const newIcons=await createIcons(),iconPaths=new Set(newIcons.map(x=>x.name));const entries=[...fixed.filter(x=>!iconPaths.has(x.name)),...newIcons,Z.stored('AndroidManifest.xml',m),Z.stored('resources.arsc',r),Z.stored('assets/capacitor.config.json',JSON.stringify({appId:id,appName:name,webDir:'www',server:{androidScheme:'https'}})),...assets.map(x=>({...x,name:pub+x.name}))];
  const blob=await sign(entries,id);output=URL.createObjectURL(blob);const a=$('apkDownload');a.href=output;a.download=id+'-'+version+'.apk';a.hidden=false;status('APK gerado e assinatura verificada localmente · '+(blob.size/1048576).toFixed(2)+' MiB. '+($('apkKeyMode').value==='new'?'Salve o backup criptografado antes de sair. ':'')+'Teste no Android.');$('apkKeyPassword').value='';
 }catch(e){status(e.message||'Falha ao gerar APK.')}finally{busy=false;$('apkBuild').disabled=!base}};
})();