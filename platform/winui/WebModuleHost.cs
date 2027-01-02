using Microsoft.UI.Xaml.Controls;
using Microsoft.Web.WebView2.Core;
using System.Text.Json.Nodes;
using System.Text.Json;

namespace Emburn.Mes.Desktop;

public sealed partial class MainWindow
{
    private WebView2? moduleWeb;
    private void CloseModuleWeb()
    {
        var old=moduleWeb;moduleWeb=null;
        if(old!=null) { try { old.Close(); } catch { } }
    }
    private async Task ShowWebModule(string id,string name)
    {
        var web=new WebView2 { Height=Math.Max(500,Root.ActualHeight-155),
            HorizontalAlignment=Microsoft.UI.Xaml.HorizontalAlignment.Stretch };
        moduleWeb=web;Page.Children.Add(web);
        try {
            string session=await client.BrowserSession();
            if(moduleWeb!=web) return;
            await web.EnsureCoreWebView2Async();
            if(moduleWeb!=web) return;
            var core=web.CoreWebView2;
            string folder=Path.Combine(AppContext.BaseDirectory,"web");
            if(!File.Exists(Path.Combine(folder,"index.html"))) throw new FileNotFoundException("Brak plików modułów aplikacji.");
            const string host="mes.emburn.local";
            core.SetVirtualHostNameToFolderMapping(host,folder,CoreWebView2HostResourceAccessKind.DenyCors);
            // Sesja pozostaje w pamięci aplikacji i pamięci sesji tego widoku.
            string bootstrap="""
                if(location.origin === 'https://mes.emburn.local') {
                  const key='mes2-auth-hjadatjvyrjexgmicggi.supabase.co';
                  window.mesTaskAll=TASK_SCOPE;
                  const seed=SESSION_VALUE;
                  if(!sessionStorage.getItem(key)) sessionStorage.setItem(key,JSON.stringify(seed));
                  const original=Storage.prototype.setItem;
                  Storage.prototype.setItem=function(k,v) {
                    original.call(this,k,v);
                    if(this===sessionStorage && k===key) {
                      try { chrome.webview.postMessage({type:'session',value:JSON.parse(v)}); } catch {}
                    }
                  };
                }
                """.Replace("TASK_SCOPE",TeamTasks?"true":"false").Replace("SESSION_VALUE",session);
            await core.AddScriptToExecuteOnDocumentCreatedAsync(bootstrap);
            core.WebMessageReceived+=(_,e)=>{
                if(moduleWeb!=web || !Uri.TryCreate(e.Source,UriKind.Absolute,out var source) ||
                    source.Scheme!="https" || source.Host!=host) return;
                try {
                    var message=JsonNode.Parse(e.WebMessageAsJson);
                    if(message?["type"]?.ToString()=="taskScope" && CanViewTeam)
                        TeamTasks=(bool?)message["all"]==true;
                    if(message?["type"]?.ToString()=="session" && message["value"] is JsonObject value)
                        client.UpdateBrowserSession(value);
                } catch { }
            };
            core.NavigationStarting+=(_,e)=>{
                if(!Uri.TryCreate(e.Uri,UriKind.Absolute,out var uri) || uri.Scheme!="https" || uri.Host!=host)
                    e.Cancel=true;
            };
            core.NewWindowRequested+=(_,e)=>{e.Handled=true;};
            core.Settings.AreDevToolsEnabled=false;
            string route=id=="administracja"?"administracja":"modul/"+Uri.EscapeDataString(id);
            core.Navigate($"https://{host}/index.html?desktop=1#/{route}");
        } catch(Exception ex) {
            if(moduleWeb!=web) return;
            CloseModuleWeb();Page.Children.Remove(web);
            Page.Children.Add(Text("Nie udało się otworzyć modułu. Sprawdź instalację WebView2. "+ex.Message,14,false,"AD3030"));
        }
    }
}
