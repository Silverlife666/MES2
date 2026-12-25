using System;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

internal sealed class DesktopUpdater {
    const string Manifest = "https://silverlife666.github.io/MES2/release.json";
    const string Storage = "https://hjadatjvyrjexgmicggi.supabase.co/storage/v1/object/authenticated/mes2-desktop-releases/";
    readonly string version;
    readonly string publicKey;
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    bool busy;
    internal string ReadyFile { get; private set; }
    internal string ReadyHash { get; private set; }
    internal string ReadyVersion { get; private set; }
    internal string CurrentVersion { get { return version; } }
    internal DesktopUpdater(string configPath) {
        var config=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(File.ReadAllText(configPath));
        version=(string)config["version"]; publicKey=(string)config["publicKey"];
        ServicePointManager.SecurityProtocol |= SecurityProtocolType.Tls12;
    }
    internal static string Hash(string path) {
        using(var sha=SHA256.Create()) using(var file=File.OpenRead(path))
            return BitConverter.ToString(sha.ComputeHash(file)).Replace("-","").ToLowerInvariant();
    }
    internal async Task<bool> CheckAsync(string token) {
        if(busy || String.IsNullOrEmpty(token) || token.Length>8192) return false;
        busy=true;
        try {
            using(var handler=new HttpClientHandler { AllowAutoRedirect=false })
            using(var client=new HttpClient(handler)) {
                client.Timeout=TimeSpan.FromMinutes(5);
                var manifest=await client.GetStringAsync(Manifest+"?desktopCheck="+DateTime.UtcNow.Ticks);
                var data=json.Deserialize<System.Collections.Generic.Dictionary<string,object>>(manifest);
                if(!data.ContainsKey("windowsPackage")) return false;
                var package=data["windowsPackage"] as System.Collections.Generic.Dictionary<string,object>;
                if(package==null) return false;
                string next=Convert.ToString(package["version"]), hash=Convert.ToString(package["sha256"]);
                Version parsed;
                if(!Regex.IsMatch(next,@"^\d+\.\d+\.\d+$") || !Version.TryParse(next,out parsed) || parsed<=new Version(version)
                   || !Regex.IsMatch(hash,@"^[a-f0-9]{64}$")) return false;
                string relative="windows/"+next+"/Emburn-MES2-Desktop-Setup.exe";
                if(Convert.ToString(package["path"])!=relative) return false;
                long expected=Convert.ToInt64(package["size"]);
                if(expected<=0 || expected>50L*1024*1024) return false;
                string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),@"Emburn\MES2\Updates",next);
                Directory.CreateDirectory(dir);
                string file=Path.Combine(dir,"Emburn-MES2-Desktop-Setup.exe");
                if(!File.Exists(file) || new FileInfo(file).Length!=expected || Hash(file)!=hash) {
                    using(var request=new HttpRequestMessage(HttpMethod.Get,Storage+relative)) {
                        request.Headers.Authorization=new AuthenticationHeaderValue("Bearer",token);
                        request.Headers.Add("apikey",publicKey);
                        using(var response=await client.SendAsync(request,HttpCompletionOption.ResponseHeadersRead)) {
                            response.EnsureSuccessStatusCode();
                            using(var input=await response.Content.ReadAsStreamAsync())
                            using(var output=File.Create(file+".part")) {
                                byte[] buffer=new byte[81920]; long total=0; int count;
                                while((count=await input.ReadAsync(buffer,0,buffer.Length))>0) {
                                    total+=count; if(total>expected) throw new IOException("Nieprawidłowy rozmiar aktualizacji.");
                                    await output.WriteAsync(buffer,0,count);
                                }
                            }
                        }
                    }
                    if(new FileInfo(file+".part").Length!=expected || Hash(file+".part")!=hash)
                        throw new IOException("Nieprawidłowa suma kontrolna aktualizacji.");
                    if(File.Exists(file)) File.Delete(file);
                    File.Move(file+".part",file);
                }
                ReadyFile=file; ReadyHash=hash; ReadyVersion=next;
                return true;
            }
        } finally { busy=false; }
    }
}
