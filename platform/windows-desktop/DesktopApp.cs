using System;
using System.IO;
using System.Diagnostics;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;
using Microsoft.Web.WebView2.Core;

internal static class DesktopApp {
    [STAThread] static void Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new MesWindow(args.Length > 0 && args[0] == "--smoke"));
    }
}
internal sealed class MesWindow : Form {
    readonly WebView2 view = new WebView2();
    readonly Button install = new Button();
    DesktopUpdater updater;
    readonly bool smoke;
    internal MesWindow(bool smokeTest) {
        smoke = smokeTest;
        if (smoke) { Opacity = 0; ShowInTaskbar = false; }
        Text = "Emburn MES 2.0";
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Width = 1360; Height = 880; MinimumSize = new System.Drawing.Size(850, 600);
        StartPosition = FormStartPosition.CenterScreen;
        view.Dock = DockStyle.Fill; Controls.Add(view);
        install.Dock=DockStyle.Bottom; install.Height=38; install.Visible=false; Controls.Add(install);
        install.Click += (s,e) => {
            try {
                if(updater==null || DesktopUpdater.Hash(updater.ReadyFile)!=updater.ReadyHash)
                    throw new IOException("Nieprawidłowa suma kontrolna.");
                if(MessageBox.Show("Zainstalować wersję "+updater.ReadyVersion+"? Zapisz wcześniej otwarte formularze.",
                    Text,MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes) return;
                Process.Start(new ProcessStartInfo(updater.ReadyFile,"--update-from "+Process.GetCurrentProcess().Id) {UseShellExecute=true});
                Close();
            } catch(Exception ex) { MessageBox.Show(ex.Message,Text); }
        };
        Shown += async (s,e) => {
            try {
                string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), @"Emburn\MES2\DesktopProfile");
                var environment = await CoreWebView2Environment.CreateAsync(null, profile);
                await view.EnsureCoreWebView2Async(environment);
                var core = view.CoreWebView2;
                updater=new DesktopUpdater(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"desktop-config.json"));
                core.WebMessageReceived += async (o,a) => {
                    Uri source;
                    if(!Uri.TryCreate(a.Source,UriKind.Absolute,out source) || source.Scheme!="https" || source.Host!="mes2.appassets.example") return;
                    try {
                        var message=new JavaScriptSerializer().Deserialize<System.Collections.Generic.Dictionary<string,object>>(a.WebMessageAsJson);
                        if(message==null || !message.ContainsKey("type") || (string)message["type"]!="mes2-update-check" || !message.ContainsKey("token")) return;
                        if(await updater.CheckAsync(message["token"] as string)) {
                            install.Text="Pobrano aktualizację "+updater.ReadyVersion+" · Zainstaluj";
                            install.Visible=true;
                        }
                    } catch { /* Następna kontrola ponowi próbę. */ }
                };
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.IsStatusBarEnabled = false;
                core.SetVirtualHostNameToFolderMapping("mes2.appassets.example", Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "assets"), CoreWebView2HostResourceAccessKind.DenyCors);
                core.NavigationStarting += (o,a) => {
                    Uri uri;
                    if (!Uri.TryCreate(a.Uri, UriKind.Absolute, out uri) || uri.Scheme != "https" || uri.Host != "mes2.appassets.example") a.Cancel = true;
                };
                core.NewWindowRequested += (o,a) => {
                    a.Handled = true;
                    Uri uri;
                    if (Uri.TryCreate(a.Uri, UriKind.Absolute, out uri) && uri.Scheme == "https") {
                        try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true }); } catch {}
                    }
                };
                if (smoke) core.NavigationCompleted += async (o,a) => {
                    await System.Threading.Tasks.Task.Delay(2500);
                    string result = await core.ExecuteScriptAsync("JSON.stringify({title:document.title,content:document.querySelector('#content')?.innerText?.slice(0,200)})");
                    File.WriteAllText(Path.Combine(Path.GetTempPath(), "mes2-desktop-smoke.txt"), a.IsSuccess + " " + result);
                    Close();
                };
                core.Navigate("https://mes2.appassets.example/index.html");
            } catch (Exception ex) {
                if (smoke) { File.WriteAllText(Path.Combine(Path.GetTempPath(), "mes2-desktop-smoke.txt"), ex.ToString()); Close(); return; }
                MessageBox.Show("Nie udało się uruchomić aplikacji. Sprawdź instalację Microsoft WebView2 Runtime.\n\n" + ex.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        };
    }
}
