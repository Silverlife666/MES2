using System;
using System.IO;
using System.Diagnostics;
using System.Drawing;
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
    readonly Button checkUpdates = new Button();
    CoreWebView2 coreView;
    bool checkingUpdates;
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
        var header=new Panel { Dock=DockStyle.Top, Height=48, BackColor=Color.FromArgb(18,38,61), Padding=new Padding(12,6,12,6) };
        var title=new Label { Text="EMBURN MES  /  2.0", ForeColor=Color.White, Dock=DockStyle.Fill, TextAlign=ContentAlignment.MiddleLeft };
        checkUpdates.Text="Sprawdź aktualizacje";
        checkUpdates.Dock=DockStyle.Right; checkUpdates.Width=175;
        checkUpdates.BackColor=Color.FromArgb(43,91,178); checkUpdates.ForeColor=Color.White;
        checkUpdates.FlatStyle=FlatStyle.Flat; checkUpdates.FlatAppearance.BorderColor=Color.FromArgb(110,151,210);
        header.Controls.Add(title); header.Controls.Add(checkUpdates); Controls.Add(header);
        checkUpdates.Click += async (s,e) => {
            if(coreView==null || updater==null) return;
            try {
                string result=await coreView.ExecuteScriptAsync("JSON.parse(sessionStorage.getItem('mes2-auth-hjadatjvyrjexgmicggi.supabase.co')||'null')?.accessToken||null");
                string token=new JavaScriptSerializer().Deserialize<string>(result);
                if(String.IsNullOrEmpty(token)) { MessageBox.Show("Zaloguj się do MES, aby sprawdzić aktualizacje.",Text); return; }
                await CheckUpdate(token,true);
            } catch(Exception ex) { MessageBox.Show("Nie udało się sprawdzić aktualizacji.\n"+ex.Message,Text); }
        };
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
                coreView=core;
                updater=new DesktopUpdater(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"desktop-config.json"));
                title.Text="EMBURN MES  /  2.0  ·  v"+updater.CurrentVersion;
                core.WebMessageReceived += async (o,a) => {
                    Uri source;
                    if(!Uri.TryCreate(a.Source,UriKind.Absolute,out source) || source.Scheme!="https" || source.Host!="mes2.appassets.example") return;
                    try {
                        var message=new JavaScriptSerializer().Deserialize<System.Collections.Generic.Dictionary<string,object>>(a.WebMessageAsJson);
                        if(message==null || !message.ContainsKey("type") || (string)message["type"]!="mes2-update-check" || !message.ContainsKey("token")) return;
                        await CheckUpdate(message["token"] as string,false);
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
                core.Navigate("https://mes2.appassets.example/index.html?mesClient=windows&shellVersion=" + Uri.EscapeDataString(updater.CurrentVersion));
            } catch (Exception ex) {
                if (smoke) { File.WriteAllText(Path.Combine(Path.GetTempPath(), "mes2-desktop-smoke.txt"), ex.ToString()); Close(); return; }
                MessageBox.Show("Nie udało się uruchomić aplikacji. Sprawdź instalację Microsoft WebView2 Runtime.\n\n" + ex.Message, Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        };
    }

    async System.Threading.Tasks.Task CheckUpdate(string token,bool interactive) {
        if(checkingUpdates) return;
        checkingUpdates=true; checkUpdates.Enabled=false;
        try {
            if(await updater.CheckAsync(token)) {
                install.Text="Pobrano aktualizację "+updater.ReadyVersion+" · Zainstaluj";
                install.Visible=true;
            } else if(interactive) MessageBox.Show("Masz aktualną wersję MES 2.0.",Text);
        } catch(Exception ex) {
            if(interactive) MessageBox.Show("Nie udało się sprawdzić aktualizacji.\n"+ex.Message,Text);
        } finally { checkingUpdates=false; checkUpdates.Enabled=true; }
    }
}
