using System;
using System.Diagnostics;
using System.IO;
using System.Windows.Forms;

internal static class MES2 {
    [STAThread] static void Main() {
        string[] paths = {
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), @"Microsoft\Edge\Application\msedge.exe"),
            Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Microsoft\Edge\Application\msedge.exe")
        };
        string edge = Array.Find(paths, File.Exists);
        if (edge == null) { MessageBox.Show("Zainstaluj Microsoft Edge, aby uruchomić MES 2.0.", "Emburn MES"); return; }
        string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Emburn\MES2\WebProfile");
        Directory.CreateDirectory(profile);
        try {
            Process.Start(new ProcessStartInfo(edge, "--app=https://silverlife666.github.io/MES2/?mesClient=windows&shellVersion=2.0.12 --user-data-dir=\"" + profile + "\" --no-first-run") { UseShellExecute = false });
        } catch (Exception e) { MessageBox.Show(e.Message, "Emburn MES"); }
    }
}
