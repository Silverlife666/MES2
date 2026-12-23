using System;
using System.IO;
using System.Reflection;
using System.Windows.Forms;

internal static class Setup {
    [STAThread] static void Main() {
        if (MessageBox.Show("Zainstalować Emburn MES 2.0 dla bieżącego użytkownika?", "Emburn MES 2.0", MessageBoxButtons.YesNo) != DialogResult.Yes) return;
        try {
            string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Programs\EmburnMES2");
            Directory.CreateDirectory(dir);
            string exe = Path.Combine(dir, "Emburn-MES2.exe");
            using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream("MES2.exe"))
            using (FileStream output = File.Create(exe)) input.CopyTo(output);
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            dynamic shell = Activator.CreateInstance(shellType);
            foreach (string folder in new [] { Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), Environment.GetFolderPath(Environment.SpecialFolder.Programs) }) {
                dynamic link = shell.CreateShortcut(Path.Combine(folder, "Emburn MES 2.0.lnk"));
                link.TargetPath = exe; link.WorkingDirectory = dir; link.Save();
            }
            MessageBox.Show("Instalacja zakończona. Skróty utworzono w menu Start i na pulpicie.", "Emburn MES 2.0");
        } catch (Exception e) { MessageBox.Show(e.Message, "Błąd instalacji"); }
    }
}
