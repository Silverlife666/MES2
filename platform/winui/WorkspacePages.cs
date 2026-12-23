using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Globalization;
using Windows.Storage.Pickers;
using Microsoft.Web.WebView2.Core;

namespace Emburn.Mes.Desktop;

public sealed partial class MainWindow
{
    private Button WorkspaceButton(string label,bool primary=false,bool danger=false) => new() {
        Content=label, CornerRadius=new CornerRadius(8), Padding=new Thickness(15,9,15,9),
        Background=Brush(danger?"B43C42":primary?Blue:"E7EFFA"),
        Foreground=Brush(primary||danger?Surface:"234E80"),
        BorderBrush=Brush(danger?"B43C42":primary?Blue:"C8D9EE"),
        FontWeight=Microsoft.UI.Text.FontWeights.SemiBold
    };
    private static double SwmMeters(double diameter,double thickness) =>
        diameter>130 && thickness>0 ? Math.PI*(diameter*diameter-130*130)/4/thickness/1000 : 0;
    private static JsonObject SwmDefaults()
    {
        var result=new JsonObject();
        foreach(var (name,d,m) in new (string,double,double)[] {
            ("Różowy 14 gsm",365,5000),("Biały 14 gsm",365,5000),("Biały 12,5 gsm",280,3000),
            ("Organic 13,5 gsm",295,5000),("Niebieski 14 gsm",359,5000),("Brązowy 14 gsm",362,5000)})
            result[name]=new JsonObject { ["thickness"]=Math.PI*(d*d-130*130)/4/(m*1000),["reference"]=$"Ø{d} mm = {m} m" };
        return result;
    }
    private static JsonObject WorkspaceEmpty()=>new() {
        ["records"]=new JsonArray(),["stock"]=new JsonArray(),["orders"]=new JsonArray(),
        ["archive"]=new JsonArray(),["assignments"]=new JsonObject()
    };
    private async Task ShowWorkspace(string module,string pageName)
    {
        bool swm=module=="calc-swm",edit=client.Permissions.Contains(module+".edit"),
            delete=client.Permissions.Contains(module+".delete"),config=client.Permissions.Contains(module+".configure");
        try {
            var snapshot=await client.Rpc("mes2_workspace_snapshot",new {p_module=module}) as JsonObject
                ?? throw new InvalidOperationException("Brak danych modułu.");
            if(current!=pageName) return;
            var data=snapshot["data"]?.DeepClone() as JsonObject ?? WorkspaceEmpty();
            long version=(long?)snapshot["version"] ?? 0;
            var tabs=new StackPanel { Orientation=Orientation.Horizontal,Spacing=8 };
            var content=new StackPanel { Spacing=12 };
            var status=Text("",14,false,Muted);
            Page.Children.Add(tabs); Page.Children.Add(status); Page.Children.Add(content);
            string tab=swm?"calc":"stock";
            async Task Save(JsonObject next,bool configure=false) {
                try {
                    status.Text="Zapisywanie…";
                    await client.Rpc("mes2_workspace_save",new {p_module=module,p_data=next,p_version=version,p_config=configure});
                    await Show(pageName);
                } catch(Exception ex) { status.Text="Nie zapisano. "+ex.Message; }
            }
            async Task<bool> Confirm(string message) {
                var dlg=new ContentDialog { XamlRoot=Root.XamlRoot,Title="Potwierdź",Content=message,PrimaryButtonText="Tak",CloseButtonText="Anuluj" };
                return await dlg.ShowAsync()==ContentDialogResult.Primary;
            }
            async Task FileExport() {
                try {
                    var picker=new FileSavePicker { SuggestedFileName=module };
                    picker.FileTypeChoices.Add("JSON",new List<string>{".json"});
                    WinRT.Interop.InitializeWithWindow.Initialize(picker,WinRT.Interop.WindowNative.GetWindowHandle(this));
                    var file=await picker.PickSaveFileAsync();
                    if(file!=null) await Windows.Storage.FileIO.WriteTextAsync(file,data.ToJsonString(new JsonSerializerOptions {WriteIndented=true}));
                } catch(Exception ex) { status.Text=ex.Message; }
            }
            async Task FileImport() {
                try {
                    var picker=new FileOpenPicker();
                    picker.FileTypeFilter.Add(".json");
                    WinRT.Interop.InitializeWithWindow.Initialize(picker,WinRT.Interop.WindowNative.GetWindowHandle(this));
                    var file=await picker.PickSingleFileAsync();
                    if(file==null) return;
                    var input=JsonNode.Parse(await Windows.Storage.FileIO.ReadTextAsync(file)) as JsonObject
                        ?? throw new InvalidOperationException("Nieprawidłowy JSON.");
                    if(swm && input["calibrations"] is JsonObject && input["records"] is JsonArray legacyRecords && input["stock"]==null) {
                        var converted=WorkspaceEmpty();converted["calibrations"]=input["calibrations"]!.DeepClone();
                        converted["records"]=Normalize(legacyRecords);input=converted;
                    } else if(!swm && input["stock"] is JsonArray legacyStock && input["order"] is JsonArray legacyOrders) {
                        var converted=WorkspaceEmpty();converted["stock"]=Normalize(legacyStock);converted["orders"]=Normalize(legacyOrders);
                        converted["assignments"]=input["executors"]?.DeepClone()??new JsonObject();
                        var archive=new JsonArray();
                        foreach(var a in (input["archive"] as JsonArray ?? new()).OfType<JsonObject>()) {
                            var d=a["data"];
                            archive.Add(new JsonObject { ["id"]=Guid.NewGuid().ToString(),["title"]=a["name"]?.ToString()??"Zestawienie",
                                ["createdAt"]=a["createdAt"]?.DeepClone(),["stock"]=Normalize(d?["stock"] as JsonArray ?? new()),
                                ["orders"]=Normalize(d?["order"] as JsonArray ?? new()),["assignments"]=d?["executors"]?.DeepClone()??new JsonObject() });
                        }
                        converted["archive"]=archive;input=converted;
                    } else throw new InvalidOperationException("Wybierz kopię modułu w formacie MES lub poprzedniej wersji.");
                    if(await Confirm("Zastąpić dane modułu kopią?")) await Save(input,true);
                } catch(Exception ex) { status.Text=ex.Message; }
            }
            async Task FileReport() {
                WebView2? printer=null;
                try {
                    var picker=new FileSavePicker { SuggestedFileName=module+"-raport" };
                    picker.FileTypeChoices.Add("PDF",new List<string>{".pdf"});
                    WinRT.Interop.InitializeWithWindow.Initialize(picker,WinRT.Interop.WindowNative.GetWindowHandle(this));
                    var file=await picker.PickSaveFileAsync();if(file==null)return;
                    string E(string? s)=>System.Net.WebUtility.HtmlEncode(s??"");
                    var html=new System.Text.StringBuilder("<!doctype html><meta charset=utf-8><style>body{font:13px Segoe UI}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccd8e4;padding:8px;text-align:left}th{background:#e8eff6}</style>");
                    html.Append("<h1>"+E(pageName)+"</h1>");
                    if(swm) {
                        html.Append("<table><tr><th>Papier</th><th>Średnica</th><th>Sztuki</th><th>Metry</th></tr>");
                        foreach(var r in (data["records"] as JsonArray ?? new()).OfType<JsonObject>())
                            html.Append($"<tr><td>{E(r["paper"]?.ToString())}</td><td>{E(r["diameter"]?.ToString())}</td><td>{E(r["quantity"]?.ToString())}</td><td>{Number(r["meters"]):N0}</td></tr>");
                    } else {
                        var totals=new Dictionary<string,(string name,double stock,double order)>();
                        foreach(string k in new[]{"stock","orders"}) foreach(var r in (data[k] as JsonArray ?? new()).OfType<JsonObject>()) {
                            string key=string.Join("|",new[]{"position","name","type"}.Select(x=>r[x]?.ToString().Trim().ToLowerInvariant()??""));
                            if(!totals.TryGetValue(key,out var v))v=(r["name"]?.ToString()??"",0,0);
                            if(k=="stock")v.stock+=Number(r["quantity"]);else v.order+=Number(r["quantity"]);totals[key]=v;
                        }
                        html.Append("<table><tr><th>Nazwa</th><th>Stan</th><th>Zamówiono</th><th>Do zamówienia</th></tr>");
                        foreach(var v in totals.Values)html.Append($"<tr><td>{E(v.name)}</td><td>{v.stock:N0}</td><td>{v.order:N0}</td><td>{Math.Max(0,v.order-v.stock):N0}</td></tr>");
                    }
                    html.Append("</table>");
                    printer=new WebView2 { Height=1 };Page.Children.Add(printer);
                    await printer.EnsureCoreWebView2Async();
                    var ready=new TaskCompletionSource<bool>();
                    printer.NavigationCompleted+=(_,e)=>ready.TrySetResult(e.IsSuccess);
                    printer.NavigateToString(html.ToString());
                    if(!await ready.Task.WaitAsync(TimeSpan.FromSeconds(20)))throw new InvalidOperationException("Nie udało się przygotować raportu.");
                    var settings=printer.CoreWebView2.Environment.CreatePrintSettings();
                    settings.Orientation=CoreWebView2PrintOrientation.Landscape;
                    if(!await printer.CoreWebView2.PrintToPdfAsync(file.Path,settings))
                        throw new InvalidOperationException("Nie udało się zapisać PDF.");
                    status.Text="Zapisano raport PDF.";
                } catch(Exception ex) { status.Text=ex.Message; }
                finally { if(printer!=null){Page.Children.Remove(printer);printer.Close();} }
            }
            async Task EditRow(string kind,JsonObject? existing=null) {
                var form=new StackPanel { Spacing=9,MinWidth=360 };
                var fields=new Dictionary<string,TextBox>();
                void Field(string key,string label,string value="") {
                    var box=new TextBox { Header=label,Text=value };
                    fields[key]=box; form.Children.Add(box);
                }
                string Val(string k,string fallback="")=>existing?[k]?.ToString()??fallback;
                var paperChoice=new ComboBox { Header="Papier",HorizontalAlignment=HorizontalAlignment.Stretch };
                var cal=data["calibrations"] as JsonObject ?? SwmDefaults();
                if(kind=="records") {
                    foreach(var p in cal) paperChoice.Items.Add(p.Key);
                    paperChoice.SelectedItem=Val("paper");
                    if(paperChoice.SelectedIndex<0 && paperChoice.Items.Count>0) paperChoice.SelectedIndex=0;
                    form.Children.Add(paperChoice);
                    Field("diameter","Średnica [mm]",Val("diameter","240"));
                    Field("quantity","Liczba sztuk",Val("quantity","1"));
                } else if(kind=="cal") {
                    Field("paper","Nazwa papieru"); Field("delivery","Opis dostawy");
                    Field("diameter","Średnica wzorcowa [mm]","365"); Field("length","Długość wzorcowa [m]","5000");
                } else if(kind=="archive") Field("title","Nazwa zestawienia");
                else {
                    Field("position","Pozycja",Val("position")); Field("name","Nazwa",Val("name"));
                    Field("type","Typ",Val("type")); Field("quantity","Ilość",Val("quantity","0"));
                }
                var error=Text("",13,false,"AD3030"); form.Children.Add(error);
                bool Num(string key,out double n)=>double.TryParse(fields[key].Text.Replace(',','.'),NumberStyles.Float,CultureInfo.InvariantCulture,out n)&&double.IsFinite(n);
                var dlg=new ContentDialog { XamlRoot=Root.XamlRoot,Title=existing==null?"Dodaj pozycję":"Edytuj pozycję",
                    Content=form,PrimaryButtonText="Zapisz",CloseButtonText="Anuluj" };
                dlg.PrimaryButtonClick+=(_,e)=>{
                    bool valid=kind switch {
                        "records"=>paperChoice.SelectedItem!=null&&Num("diameter",out var d)&&d>130&&Num("quantity",out var q)&&q>=1&&q==Math.Floor(q),
                        "cal"=>!string.IsNullOrWhiteSpace(fields["paper"].Text)&&Num("diameter",out var cd)&&cd>130&&Num("length",out var cl)&&cl>0,
                        "archive"=>!string.IsNullOrWhiteSpace(fields["title"].Text),
                        _=>!string.IsNullOrWhiteSpace(fields["name"].Text)&&Num("quantity",out var n)&&n>=0
                    };
                    if(!valid){e.Cancel=true;error.Text="Sprawdź dane formularza.";}
                };
                if(await dlg.ShowAsync()!=ContentDialogResult.Primary) return;
                var next=(JsonObject)data.DeepClone();
                if(kind=="cal") {
                    var c=next["calibrations"] as JsonObject ?? SwmDefaults();
                    Num("diameter",out var d); Num("length",out var l);
                    c[fields["paper"].Text.Trim()]=new JsonObject { ["thickness"]=Math.PI*(d*d-130*130)/4/(l*1000),
                        ["reference"]=$"{fields["delivery"].Text} · Ø{d} mm = {l} m" };
                    next["calibrations"]=c; await Save(next,true); return;
                }
                var list=next[kind] as JsonArray ?? new JsonArray();
                if(next[kind]==null) next[kind]=list;
                var row=new JsonObject { ["id"]=existing?["id"]?.ToString()??Guid.NewGuid().ToString(),
                    ["createdAt"]=existing?["createdAt"]?.ToString()??DateTimeOffset.UtcNow.ToString("O") };
                foreach(var (key,box) in fields) row[key]=box.Text.Trim();
                if(kind=="records") {
                    string paper=paperChoice.SelectedItem.ToString()!;
                    Num("diameter",out var d); Num("quantity",out var q);
                    double t=Number(cal[paper]?["thickness"]),m=SwmMeters(d,t);
                    row["paper"]=paper;row["diameter"]=d;row["quantity"]=q;row["metersPerPiece"]=m;row["meters"]=m*q;
                } else if(kind=="archive") {
                    foreach(string k in new[]{"stock","orders","assignments"}) row[k]=data[k]?.DeepClone();
                } else { Num("quantity",out var q);row["quantity"]=q; }
                if(existing!=null) {
                    int i=list.ToList().FindIndex(x=>x?["id"]?.ToString()==existing["id"]?.ToString());
                    if(i>=0) list[i]=row;
                } else list.Insert(0,row);
                await Save(next);
            }
            void Render() {
                tabs.Children.Clear();content.Children.Clear();
                var choices=swm?new[]{("calc","Kalkulator"),("records","Inwentaryzacja"),("cal","Kalibracje"),("summary","Podsumowanie")}:
                    new[]{("stock","Stan magazynowy"),("orders","Zamówienie"),("summary","Zestawienie"),("archive","Archiwum")};
                foreach(var (key,label) in choices) {
                    var b=WorkspaceButton(label,key==tab);
                    b.IsEnabled=key!=tab;
                    b.Click+=(_,_)=>{tab=key;Render();}; tabs.Children.Add(b);
                }
                void Action(string label,Func<Task> run,bool enabled=true) {
                    var b=WorkspaceButton(label,true); b.IsEnabled=enabled;
                    b.Click+=async (_,_)=>{try{await run();}catch(Exception ex){status.Text=ex.Message;}};
                    content.Children.Add(b);
                }
                if(tab=="calc") {
                    var d=new TextBox { Header="Średnica zewnętrzna [mm]",Text="365" };
                    var result=new StackPanel { Spacing=0 };
                    void Calculate() {
                        double.TryParse(d.Text.Replace(',','.'),NumberStyles.Float,CultureInfo.InvariantCulture,out var diameter);
                        var cal=data["calibrations"] as JsonObject ?? SwmDefaults();
                        result.Children.Clear();
                        result.Children.Add(Card(Text("PAPIER                                      DŁUGOŚĆ [M]                         KALIBRACJA",12,true,Muted),"E5EDF6",12));
                        foreach(var p in cal.OrderBy(p=>p.Key)) {
                            var row=new Grid { ColumnSpacing=12 };
                            row.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(2,GridUnitType.Star) });
                            row.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
                            row.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(2,GridUnitType.Star) });
                            var name=Text(p.Key,14,true);row.Children.Add(name);
                            var length=Text($"{SwmMeters(diameter,Number(p.Value?["thickness"])):N1} m",15,true,Blue);
                            Grid.SetColumn(length,1);row.Children.Add(length);
                            var reference=Text(p.Value?["reference"]?.ToString()??"—",13,false,Muted);
                            Grid.SetColumn(reference,2);row.Children.Add(reference);
                            result.Children.Add(Card(row,"F8FAFD",10));
                        }
                    }
                    d.TextChanged+=(_,_)=>Calculate();content.Children.Add(Text("Tuleja wewnętrzna: 130 mm"));content.Children.Add(d);content.Children.Add(result);Calculate();
                } else if(tab=="cal") {
                    var cal=data["calibrations"] as JsonObject ?? SwmDefaults();
                    foreach(var p in cal) content.Children.Add(Text(p.Key+" · "+p.Value?["reference"]));
                    Action("Dodaj lub zmień kalibrację",()=>EditRow("cal"),config);
                } else if(tab=="summary" && swm) {
                    var rows=(data["records"] as JsonArray ?? new()).OfType<JsonObject>();
                    foreach(var g in rows.GroupBy(r=>r["paper"]?.ToString()??""))
                        content.Children.Add(Text($"{g.Key} · {g.Sum(r=>Number(r["quantity"])):N0} szt. · {g.Sum(r=>Number(r["meters"])):N0} m"));
                } else if(tab=="summary") {
                    var map=new Dictionary<string,(JsonObject row,double stock,double order)>();
                    foreach(string k in new[]{"stock","orders"}) foreach(var r in (data[k] as JsonArray ?? new()).OfType<JsonObject>()) {
                        string key=string.Join("|",new[]{"position","name","type"}.Select(x=>r[x]?.ToString().Trim().ToLowerInvariant()??""));
                        if(!map.TryGetValue(key,out var v)) v=(r,0,0);
                        if(k=="stock") v.stock+=Number(r["quantity"]); else v.order+=Number(r["quantity"]);
                        map[key]=v;
                    }
                    foreach(var (key,v) in map) {
                        var line=new StackPanel { Spacing=7 };
                        line.Children.Add(Text($"{v.row["name"]} · stan {v.stock:N0} · zamówiono {v.order:N0} · do zamówienia {Math.Max(0,v.order-v.stock):N0}"));
                        var assignment=new TextBox { Header="Wykonawca",Text=data["assignments"]?[key]?.ToString()??"",IsEnabled=edit };
                        line.Children.Add(assignment);
                        var apply=new Button { Content="Zapisz przypisanie",IsEnabled=edit };
                        apply.Click+=async (_,_)=>{
                            var n=(JsonObject)data.DeepClone();
                            var assignments=n["assignments"] as JsonObject ?? new JsonObject();
                            assignments[key]=assignment.Text;n["assignments"]=assignments;await Save(n);
                        };
                        line.Children.Add(apply);content.Children.Add(Card(line));
                    }
                    Action("Zapisz do archiwum",()=>EditRow("archive"),edit);
                } else {
                    if(tab!="archive") Action("Dodaj pozycję",()=>EditRow(tab),edit);
                    foreach(var row in (data[tab] as JsonArray ?? new()).OfType<JsonObject>()) {
                        var block=new StackPanel { Spacing=7 };
                        block.Children.Add(Text(tab switch {
                            "records"=>$"{row["paper"]} · Ø{row["diameter"]} mm · {row["quantity"]} szt. · {Number(row["meters"]):N0} m",
                            "archive"=>row["title"]?.ToString()??"Zestawienie",
                            _=>$"{row["position"]} · {row["name"]} · {row["type"]} · {row["quantity"]} szt."
                        },15,true));
                        var buttons=new StackPanel { Orientation=Orientation.Horizontal,Spacing=8 };
                        if(tab!="archive") {
                            var e=new Button { Content="Edytuj",IsEnabled=edit };
                            e.Click+=async (_,_)=>await EditRow(tab,row);buttons.Children.Add(e);
                        } else {
                            var restore=new Button { Content="Przywróć",IsEnabled=edit };
                            restore.Click+=async (_,_)=>{
                                if(!await Confirm("Zastąpić bieżące zestawienie?")) return;
                                var n=(JsonObject)data.DeepClone();
                                foreach(string k in new[]{"stock","orders","assignments"}) n[k]=row[k]?.DeepClone();
                                await Save(n);
                            }; buttons.Children.Add(restore);
                        }
                        var del=new Button { Content="Usuń",IsEnabled=delete };
                        del.Click+=async (_,_)=>{
                            if(!await Confirm("Usunąć pozycję?")) return;
                            var n=(JsonObject)data.DeepClone();var list=(JsonArray)n[tab]!;
                            for(int i=list.Count-1;i>=0;i--) if(list[i]?["id"]?.ToString()==row["id"]?.ToString()) list.RemoveAt(i);
                            await Save(n);
                        }; buttons.Children.Add(del);block.Children.Add(buttons);content.Children.Add(Card(block));
                    }
                }
            }
            var tools=new StackPanel { Orientation=Orientation.Horizontal,Spacing=8 };
            var export=new Button { Content="Eksport JSON" };export.Click+=async (_,_)=>await FileExport();tools.Children.Add(export);
            var import=new Button { Content="Import JSON",IsEnabled=config };import.Click+=async (_,_)=>await FileImport();tools.Children.Add(import);
            var reload=new Button { Content="Odśwież" };reload.Click+=async (_,_)=>await Show(pageName);tools.Children.Add(reload);
            var pdf=new Button { Content="Raport PDF" };pdf.Click+=async (_,_)=>await FileReport();tools.Children.Add(pdf);
            Page.Children.Add(tools);Render();
        } catch(Exception ex) { if(current==pageName) Page.Children.Add(Text(ex.Message,14,false,"AD3030")); }
    }
    private static JsonArray Normalize(JsonArray source) {
        var result=new JsonArray();
        foreach(var item in source.OfType<JsonObject>()) {
            var row=(JsonObject)item.DeepClone();if(row["id"]==null)row["id"]=Guid.NewGuid().ToString();result.Add(row);
        }
        return result;
    }
}
