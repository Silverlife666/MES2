import os
import json
import re
import shutil
import subprocess
import tempfile
import zipfile
from pathlib import Path

here = Path(__file__).resolve().parent
source = Path(os.environ.get("MES2_SOURCE_ROOT", str(here.parents[1])))
sdk = Path(os.environ.get("WEBVIEW2_SDK_DIR", str(Path(os.environ["LOCALAPPDATA"]) / "MES2-Backups/tools/webview2-sdk/package")))
compiler = Path(os.environ["WINDIR"]) / "Microsoft.NET/Framework64/v4.0.30319/csc.exe"
version = json.loads((source / "release.json").read_text(encoding="utf-8-sig"))["windowsVersion"]
output = Path(os.environ.get("MES2_DESKTOP_OUTPUT", str(source/"dist"))) / ("MES2-Windows-Desktop-" + version)
output.mkdir(parents=True, exist_ok=True)
work = Path(tempfile.mkdtemp(prefix="build-", dir=here))
payload = work / "payload"
assets = payload / "assets"
assets.mkdir(parents=True)
for name in ["index.html", "styles.css", "dashboard.css", "mobile-shell.css", "office.css", "office-status.css", "manifest.webmanifest", "release.json"]:
    shutil.copy2(source / name, assets / name)
for name in ["src", "vendor", "icons"]:
    shutil.copytree(source / name, assets / name)

# Desktop uses its own installed assets and receives updates through the installer.
main = assets / "src/main.js"
text = main.read_text(encoding="utf-8-sig")
text = text.replace("installPushSettings();", "// Push is available in the browser/PWA version.")
main.write_text(text, encoding="utf-8")
desktop_js=(here / "desktop-releases.js").read_text(encoding="utf-8-sig")
main_text=(source/"src/main.js").read_text(encoding="utf-8-sig")
session_version=re.search(r"shared-session\.js\?v=([^'\"]+)",main_text).group(1)
desktop_js=desktop_js.replace("firmowe-20261223-14",session_version)
(assets / "src/releases.js").write_text(desktop_js,encoding="utf-8")
project=(source/"src/production-project.js").read_text(encoding="utf-8-sig")
key=re.search(r"""publicKey\s*:\s*['\"]([^'\"]+)['\"]""",project).group(1)
(payload/"desktop-config.json").write_text(json.dumps({"version":version,"publicKey":key}),encoding="utf-8")
lib = sdk / "lib/net462"
for name in ["Microsoft.Web.WebView2.Core.dll", "Microsoft.Web.WebView2.WinForms.dll"]:
    shutil.copy2(lib / name, payload / name)
shutil.copy2(sdk / "runtimes/win-x64/native/WebView2Loader.dll", payload / "WebView2Loader.dll")
def compile(args):
    subprocess.run([str(compiler), "/nologo", "/target:winexe", "/platform:x64", *map(str,args)], check=True)
compile(["/win32icon:"+str(here / "emburn.ico"), "/reference:System.Windows.Forms.dll", "/reference:System.Drawing.dll",
         "/reference:System.Net.Http.dll", "/reference:System.Web.Extensions.dll",
         "/reference:"+str(payload / "Microsoft.Web.WebView2.Core.dll"),
         "/reference:"+str(payload / "Microsoft.Web.WebView2.WinForms.dll"),
         "/out:"+str(payload / "Emburn-MES2-Desktop.exe"), here / "DesktopApp.cs", here / "DesktopUpdater.cs"])
archive = work / "payload.zip"
with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
    for path in payload.rglob("*"):
        if path.is_file():
            z.write(path, path.relative_to(payload).as_posix())
compile(["/win32icon:"+str(here / "emburn.ico"), "/reference:System.Windows.Forms.dll", "/reference:System.IO.Compression.dll",
         "/reference:Microsoft.CSharp.dll", "/resource:"+str(archive)+",payload.zip",
         "/out:"+str(output / "Emburn-MES2-Desktop-Setup.exe"), here / "DesktopSetup.cs"])
print(output / "Emburn-MES2-Desktop-Setup.exe")
print("Smoke test payload:", payload)
