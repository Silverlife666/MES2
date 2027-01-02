using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using System.Diagnostics;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json.Nodes;
using System.Text.Json;

namespace Emburn.Mes.Desktop;

public sealed partial class MainWindow
{
    private bool checkingDesktopUpdate;
    private const string DesktopVersion="3.0.41";
    private static readonly Uri UpdateBase=new("https://silverlife666.github.io/MES2/");
    private async Task CheckDesktopUpdate(bool quiet)
    {
        if(checkingDesktopUpdate)return;
        checkingDesktopUpdate=true;
        async Task Alert(string text) {
            if(Root.XamlRoot==null)return;
            await new ContentDialog { XamlRoot=Root.XamlRoot,Title="Aktualizacje MES",Content=text,CloseButtonText="OK" }.ShowAsync();
        }
        try {
            using var http=new HttpClient { Timeout=TimeSpan.FromMinutes(5) };
            string json=await http.GetStringAsync(new Uri(UpdateBase,"desktop3-release.json"));
            var manifest=JsonNode.Parse(json) ?? throw new InvalidOperationException("Brak informacji o wydaniu.");
            var latest=Version.Parse(manifest["version"]!.ToString());
            if(latest<=Version.Parse(DesktopVersion)) { if(!quiet)await Alert("Masz aktualną wersję MES 3.0.");return; }
            string relative=manifest["path"]!.ToString(),hash=manifest["sha256"]!.ToString();
            if(!System.Text.RegularExpressions.Regex.IsMatch(relative,@"^desktop3/[0-9.]+/Emburn-MES-Desktop-3\.[0-9.]+\.zip$") ||
               !System.Text.RegularExpressions.Regex.IsMatch(hash,@"^[a-fA-F0-9]{64}$"))
                throw new InvalidOperationException("Nieprawidłowa informacja o wydaniu.");
            string target=Path.GetFullPath(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","EmburnMES3")).TrimEnd('\\');
            if(!string.Equals(Path.GetFullPath(AppContext.BaseDirectory).TrimEnd('\\'),target,StringComparison.OrdinalIgnoreCase)) {
                if(!quiet)await Alert("Dostępna wersja "+latest+". Automatyczne aktualizacje działają po instalacji w katalogu użytkownika.");
                return;
            }
            var answer=await new ContentDialog { XamlRoot=Root.XamlRoot,Title="Dostępna aktualizacja",
                Content="Wersja "+latest+". Aplikacja zostanie uruchomiona ponownie po aktualizacji.",
                PrimaryButtonText="Aktualizuj",CloseButtonText="Później" }.ShowAsync();
            if(answer!=ContentDialogResult.Primary)return;
            string temp=Path.Combine(Path.GetTempPath(),"EmburnMES3-"+Guid.NewGuid().ToString("N"));
            Directory.CreateDirectory(temp);
            string zip=Path.Combine(temp,"update.zip");
            using(var response=await http.GetAsync(new Uri(UpdateBase,relative))) {
                response.EnsureSuccessStatusCode();
                await using var file=File.Create(zip);await response.Content.CopyToAsync(file);
            }
            using(var stream=File.OpenRead(zip)) {
                string actual=Convert.ToHexString(await SHA256.HashDataAsync(stream));
                if(!actual.Equals(hash,StringComparison.OrdinalIgnoreCase))throw new InvalidOperationException("Suma kontrolna aktualizacji jest nieprawidłowa.");
            }
            string unpack=Path.Combine(temp,"app");Directory.CreateDirectory(unpack);
            using(var archive=ZipFile.OpenRead(zip)) {
                foreach(var entry in archive.Entries) {
                    string destination=Path.GetFullPath(Path.Combine(unpack,entry.FullName));
                    if(!destination.StartsWith(unpack+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                        throw new InvalidOperationException("Nieprawidłowy plik aktualizacji.");
                    if(entry.FullName.EndsWith('/'))Directory.CreateDirectory(destination);
                    else {Directory.CreateDirectory(Path.GetDirectoryName(destination)!);entry.ExtractToFile(destination);}
                }
            }
            if(!File.Exists(Path.Combine(unpack,"Emburn.MES.Desktop.exe")))throw new InvalidOperationException("Brak aplikacji w aktualizacji.");
            string helper=Path.Combine(temp,"Apply-MES3Update.ps1");
            File.Copy(Path.Combine(AppContext.BaseDirectory,"Apply-MES3Update.ps1"),helper);
            var start=new ProcessStartInfo("powershell.exe") { UseShellExecute=false,CreateNoWindow=true };
            foreach(string arg in new[]{"-NoProfile","-ExecutionPolicy","Bypass","-File",helper,"-Source",unpack,
                "-Target",target,"-ProcessIdToWait",Environment.ProcessId.ToString()})start.ArgumentList.Add(arg);
            Process.Start(start);Close();
        } catch(Exception ex) { if(!quiet)await Alert("Nie udało się sprawdzić aktualizacji. "+ex.Message); }
        finally {checkingDesktopUpdate=false;}
    }
}



