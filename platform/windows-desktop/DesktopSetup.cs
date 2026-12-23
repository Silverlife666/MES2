using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Diagnostics;
using System.Windows.Forms;

internal static class DesktopSetup {
    [STAThread] static void Main(string[] args) {
        if(args.Length==2 && args[0]=="--update-from") {
            int pid;
            if(!Int32.TryParse(args[1],out pid)) return;
            try { using(var process=Process.GetProcessById(pid)) { if(!process.WaitForExit(30000)) return; } }
            catch(ArgumentException) {}
        }
        if (MessageBox.Show("Zainstalować Emburn MES 2.0 Desktop dla bieżącego użytkownika?", "Emburn MES", MessageBoxButtons.YesNo) != DialogResult.Yes) return;
        try {
            string dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\EmburnMES2Desktop");
            Directory.CreateDirectory(dir);
            using (var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
            using (var zip=new ZipArchive(stream, ZipArchiveMode.Read)) {
                foreach (var entry in zip.Entries) {
                    string dest=Path.GetFullPath(Path.Combine(dir,entry.FullName));
                    if (!dest.StartsWith(Path.GetFullPath(dir)+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)) throw new IOException("Nieprawidłowa ścieżka");
                    if (entry.FullName.EndsWith("/")) { Directory.CreateDirectory(dest); continue; }
                    Directory.CreateDirectory(Path.GetDirectoryName(dest));
                    using (var input=entry.Open()) using (var output=File.Create(dest)) input.CopyTo(output);
                }
            }
            Type t=Type.GetTypeFromProgID("WScript.Shell");
            dynamic shell=Activator.CreateInstance(t);
            foreach(string folder in new[]{Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Environment.GetFolderPath(Environment.SpecialFolder.Programs)}) {
                dynamic link=shell.CreateShortcut(Path.Combine(folder,"Emburn MES 2.0 Desktop.lnk"));
                link.TargetPath=Path.Combine(dir,"Emburn-MES2-Desktop.exe"); link.IconLocation=Path.Combine(dir,"Emburn-MES2-Desktop.exe")+",0"; link.WorkingDirectory=dir; link.Save();
            }
            MessageBox.Show("Instalacja zakończona. Uruchom aplikację ze skrótu Emburn MES 2.0 Desktop.", "Emburn MES");
        } catch(Exception ex) {
            MessageBox.Show("Instalacja nie powiodła się. Zamknij aplikację i spróbuj ponownie.\n"+ex.Message,"Emburn MES");
        }
    }
}
