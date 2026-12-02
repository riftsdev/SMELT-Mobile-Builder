import os, re, pathlib, zipfile, shutil, urllib.request, urllib.parse, stat, json, unicodedata
from pathlib import Path

name=os.environ.get("APP_NAME","SMELT Demo")
app_id=os.environ.get("APP_ID","com.smelt.demo")
url=os.environ.get("SOURCE_URL","").strip()
if not re.fullmatch(r"[\w .()-]{1,50}",name) or not re.fullmatch(r"[a-z][a-z0-9]*(?:\.[a-z][a-z0-9_]*){2,5}",app_id):
    raise SystemExit("Invalid app name or package identifier")
work=Path("build-app")
work.mkdir()
web=work/"www"
web.mkdir()
allowed={".html",".htm",".css",".js",".mjs",".json",".png",".jpg",".jpeg",".webp",".gif",".svg",".ico",".woff",".woff2",".ttf",".otf",".glb",".gltf",".bin",".obj",".mtl",".ktx",".ktx2",".wasm",".mp3",".wav",".ogg",".mp4",".webm",".txt",".atlas",".data"}
limit=64*1024*1024
if url:
    u=urllib.parse.urlsplit(url)
    github_ok=u.netloc=="github.com" and re.fullmatch(r"/riftsdev/[A-Za-z0-9_.-]+/releases/download/[^/]+/[^/]+\.(zip|html)",u.path,re.I)
    smelt_ok=u.netloc=="smelt.kg-digital-studio.workers.dev" and re.fullmatch(r"/mobile-source/[a-f0-9-]{36}\.(zip|html)",u.path)
    if u.scheme!="https" or not (github_ok or smelt_ok) or u.query or u.fragment:
        raise SystemExit("Use a public SMELT source or riftsdev GitHub Release asset.")
    class Redirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,req,fp,code,msg,headers,newurl):
            n=urllib.parse.urlsplit(newurl)
            if smelt_ok or n.scheme!="https" or n.netloc not in ("github.com","release-assets.githubusercontent.com","objects.githubusercontent.com"):
                raise ValueError("Unexpected download host")
            return super().redirect_request(req,fp,code,msg,headers,newurl)
    target=work/"input"
    with urllib.request.build_opener(Redirect()).open(urllib.request.Request(url,headers={"User-Agent":"SMELT-Mobile-Builder"}),timeout=45) as response, target.open("wb") as out:
        total=0
        while True:
            chunk=response.read(65536)
            if not chunk: break
            total+=len(chunk)
            if total>limit: raise ValueError("Download too large (64 MiB)")
            out.write(chunk)
    if u.path.lower().endswith(".html"):
        shutil.copyfile(target,web/"index.html")
    else:
        with zipfile.ZipFile(target) as z:
            entries=[i for i in z.infolist() if not i.is_dir() and not i.filename.startswith("__MACOSX/")]
            if len(entries)>2000 or sum(i.file_size for i in entries)>128*1024*1024: raise ValueError("Archive exceeds limits")
            names=[pathlib.PurePosixPath(i.filename) for i in entries]
            prefix=names[0].parts[0] if names and all(len(p.parts)>1 and p.parts[0]==names[0].parts[0] for p in names) else None
            used=set()
            for i,p in zip(entries,names):
                if p.is_absolute() or ".." in p.parts or "\\" in i.filename or ":" in i.filename or stat.S_ISLNK(i.external_attr>>16):
                    raise ValueError("Unsafe archive path")
                parts=p.parts[1:] if prefix else p.parts
                if not parts or any(x.startswith(".") for x in parts): continue
                dest=web.joinpath(*parts)
                if dest.suffix.lower() not in allowed: continue
                key=unicodedata.normalize("NFC","/".join(parts)).casefold()
                if key in used: raise ValueError("Duplicate archive path")
                used.add(key)
                dest.parent.mkdir(parents=True,exist_ok=True)
                with z.open(i) as src,dest.open("wb") as dst: shutil.copyfileobj(src,dst)
    target.unlink()
else:
    shutil.copyfile("demo/index.html",web/"index.html")
if not (web/"index.html").is_file(): raise SystemExit("ZIP must contain index.html at root (or one common outer folder).")
# Never run scripts, npm hooks or build files from uploaded web assets.
(work/"package.json").write_text(json.dumps({"name":"smelt-wrapper","version":"1.0.0","private":True}))
(work/"capacitor.config.json").write_text(json.dumps({"appId":app_id,"appName":name,"webDir":"www","server":{"androidScheme":"https"}},ensure_ascii=False))
print("Web assets prepared. No game scripts executed.")
