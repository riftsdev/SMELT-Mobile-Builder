import os, sys, plistlib, pathlib, xml.etree.ElementTree as ET
from pathlib import Path
target=sys.argv[1]
orientation=os.environ.get("ORIENTATION","auto")
fullscreen=os.environ.get("FULLSCREEN","false")=="true"
if orientation not in ("auto","portrait","landscape"): raise SystemExit("Invalid orientation")
root=Path("build-app")
if target=="android":
    ns="http://schemas.android.com/apk/res/android"
    ET.register_namespace("android",ns)
    manifest=root/"android/app/src/main/AndroidManifest.xml"
    tree=ET.parse(manifest)
    activity=tree.getroot().find("application/activity")
    if activity is None: raise SystemExit("Main activity missing")
    if orientation!="auto": activity.set("{"+ns+"}screenOrientation", "sensorLandscape" if orientation=="landscape" else "portrait")
    else: activity.attrib.pop("{"+ns+"}screenOrientation",None)
    tree.write(manifest,encoding="utf-8",xml_declaration=True)
    if fullscreen:
        files=list((root/"android/app/src/main/java").rglob("MainActivity.java"))
        if len(files)!=1: raise SystemExit("MainActivity not found")
        f=files[0]
        src=f.read_text()
        index=src.rfind("}")
        src=src[:index]+"""
    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) {
            if (android.os.Build.VERSION.SDK_INT >= 30) {
                android.view.WindowInsetsController c = getWindow().getInsetsController();
                if (c != null) {
                    c.hide(android.view.WindowInsets.Type.systemBars());
                    c.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                }
            } else {
                getWindow().getDecorView().setSystemUiVisibility(5894);
            }
        }
    }
"""+src[index:]
        f.write_text(src)
elif target=="ios":
    f=root/"ios/App/App/Info.plist"
    with f.open("rb") as inp: info=plistlib.load(inp)
    if orientation=="portrait": orientations=["UIInterfaceOrientationPortrait"]
    elif orientation=="landscape": orientations=["UIInterfaceOrientationLandscapeLeft","UIInterfaceOrientationLandscapeRight"]
    else: orientations=["UIInterfaceOrientationPortrait","UIInterfaceOrientationLandscapeLeft","UIInterfaceOrientationLandscapeRight"]
    info["UISupportedInterfaceOrientations"]=orientations
    info["UISupportedInterfaceOrientations~ipad"]=orientations
    if orientation!="auto": info["UIRequiresFullScreen"]=True
    if fullscreen:
        info["UIStatusBarHidden"]=True
        info["UIViewControllerBasedStatusBarAppearance"]=False
    with f.open("wb") as out: plistlib.dump(info,out)
else: raise SystemExit("Unknown platform")
# Optional square PNG from a ZIP. Decode with pixel and byte limits, never execute assets.
icon=root/"www/smelt-icon.png"
if icon.is_file():
    if icon.stat().st_size>4*1024*1024: raise SystemExit("Icon too large")
    from PIL import Image
    Image.MAX_IMAGE_PIXELS=4096*4096
    with Image.open(icon,formats=["PNG"]) as im:
        if im.width!=im.height or not 128<=im.width<=2048: raise SystemExit("Icon must be square PNG (128–2048 px)")
        im.load()
        bg=Image.new("RGB",im.size,(16,19,22))
        rgba=im.convert("RGBA")
        bg.paste(rgba,mask=rgba.getchannel("A"))
        if target=="android":
            res=root/"android/app/src/main/res"
            for density,size in [("mdpi",48),("hdpi",72),("xhdpi",96),("xxhdpi",144),("xxxhdpi",192)]:
                folder=res/("mipmap-"+density)
                folder.mkdir(exist_ok=True)
                for fname in ["ic_launcher.png","ic_launcher_round.png"]:
                    bg.resize((size,size),Image.Resampling.LANCZOS).save(folder/fname)
            for p in (res/"mipmap-anydpi-v26").glob("ic_launcher*.xml"): p.unlink()
        else:
            folder=root/"ios/App/App/Assets.xcassets/AppIcon.appiconset"
            folder.mkdir(parents=True,exist_ok=True)
            bg.resize((1024,1024),Image.Resampling.LANCZOS).save(folder/"AppIcon-1024.png")
            (folder/"Contents.json").write_text('{"images":[{"filename":"AppIcon-1024.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}')
print("Native settings configured for",target)
