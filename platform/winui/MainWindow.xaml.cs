using Microsoft.UI;
using Microsoft.UI.Windowing;
using Microsoft.UI.Xaml;
using Microsoft.UI.Xaml.Controls;
using Microsoft.UI.Xaml.Media;
using Microsoft.UI.Text;
using System.Text.Json.Nodes;
using Windows.Graphics;
using WinRT.Interop;

namespace Emburn.Mes.Desktop;

public sealed partial class MainWindow : Window
{
    private sealed record DashboardSnapshot(JsonNode? Value,bool Ok);
    private sealed record DashboardState(string Kind,string Label,string Detail);
    private readonly Grid Root = new();
    private readonly Grid Sidebar = new();
    private readonly StackPanel Navigation = new() { Spacing=3 };
    private readonly TextBlock Account = new() { TextWrapping=TextWrapping.Wrap };
    private readonly StackPanel Page = new() { Spacing=20 };
    private readonly ScrollViewer PageScroll = new();
    private readonly TextBlock Breadcrumb = new();
    private readonly Button InboxButton = new() { Content="Powiadomienia (0)",CornerRadius=new CornerRadius(8) };
    private readonly Grid Body = new();
    private readonly MesClient client = new();
    private string current = "";
    private readonly (string Id, string Name, string Rpc)[] modules = {
        ("bobina","Bobina",""), ("pakowanie","Pakowanie","mes2_packing_snapshot"),
        ("klejenie","Klejenie","mes2_glue_snapshot"), ("hala","Hala","mes2_hall_snapshot"),
        ("karta","Karta pracy","mes2_card_snapshot"), ("atm","ATM · Cięcie stosów","mes2_atm_snapshot"),
        ("harmonogram","Plan produkcji","mes2_schedule_snapshot"), ("dostawy","Harmonogram - Biuro","mes2_office_snapshot"),
        ("packing-list","Packing List","mes2_packing_list_snapshot"), ("zamowienia","Zamówienia do drukarni","mes2_document_snapshot"),
        ("tds","TDS","mes2_document_snapshot"), ("ppwr","PPWR","mes2_ppwr_snapshot"),
        ("calc-swm","Calc SWM","mes2_workspace_snapshot"), ("zapotrzebowanie","Zapotrzebowanie","mes2_workspace_snapshot"), ("e-order","E-Order","mes2_tool_snapshot"), ("box-paleta","Box Paleta","mes2_tool_snapshot"), ("magazyn","Magazyn","")
    };
    private static readonly Dictionary<string,string> Labels = new() {
        ["name"]="Nazwa", ["id"]="Id", ["target"]="Cel", ["paper"]="Papier", ["capacity"]="Pojemność [m]",
        ["length"]="Długość [m]", ["roll_length"]="Długość [m]", ["due"]="Termin", ["closed"]="Zamknięte",
        ["kind"]="Rodzaj", ["roll"]="Rolki", ["packed"]="Spakowano", ["shortage"]="Braki", ["glued"]="Klejenie",
        ["date"]="Data", ["day"]="Data", ["produced"]="Wykonano", ["waste"]="Odpad", ["machine"]="Maszyna",
        ["shift"]="Zmiana", ["bobbin"]="Bobina", ["remaining"]="Pozostało", ["reason"]="Przyczyna",
        ["quantity"]="Ilość", ["email"]="E-mail", ["role"]="Rola", ["status"]="Status", ["employee"]="Pracownik"
    };
    private static Windows.UI.Color Color(string hex) => Windows.UI.Color.FromArgb(255,
        Convert.ToByte(hex.Substring(0,2),16),Convert.ToByte(hex.Substring(2,2),16),Convert.ToByte(hex.Substring(4,2),16));
    private static SolidColorBrush Brush(string hex) => new(Color(hex));
    private const string Ink="172B42", Muted="526880", Blue="235AC5", Line="DCE5EF", Surface="FFFFFF", Back="F1F5F9", Navy="142C46";
    private TextBlock Text(string text, double size=14, bool bold=false, string color=Ink) => new() {
        Text=text, FontSize=size, FontWeight=bold?FontWeights.SemiBold:FontWeights.Normal,
        Foreground=Brush(color), TextWrapping=TextWrapping.Wrap, FontFamily=new FontFamily("Segoe UI")
    };
    private FontIcon Icon(string glyph, string color, double size=18) => new() {
        Glyph=glyph, FontFamily=new FontFamily("Segoe Fluent Icons"), FontSize=size, Foreground=Brush(color)
    };
    private Border Card(UIElement child, string background=Surface, double padding=20) => new() {
        Background=Brush(background), BorderBrush=Brush(Line), BorderThickness=new Thickness(1),
        CornerRadius=new CornerRadius(14), Padding=new Thickness(padding), Child=child
    };
    private static string Glyph(string id) => id switch {
        "bobina"=>"\uE7F1","pakowanie"=>"\uE7B8","klejenie"=>"\uE71B","hala"=>"\uE80A",
        "karta"=>"\uE8A5","atm"=>"\uE8C6","harmonogram"=>"\uE787","dostawy"=>"\uE823",
        "packing-list"=>"\uE7C3","zamowienia"=>"\uE8A5","tds"=>"\uE8A5","ppwr"=>"\uE8A5",
        "calc-swm"=>"∑","zapotrzebowanie"=>"\uE9D2","e-order"=>"\uE8A5","box-paleta"=>"\uE7B8",
        "magazyn"=>"\uE7B8",_=>"\uE80F"
    };
    private static string Description(string id) => id switch {
        "bobina"=>"Etap 1 · Zlecenia i produkcja bobin", "pakowanie"=>"Etap 2 · Ewidencja pakowania",
        "klejenie"=>"Etap 3 · Produkcja i rozliczenia", "hala"=>"Przepływ produkcji i bufory WIP",
        "karta"=>"Czas pracy i wykonanie", "atm"=>"Ewidencja cięcia i odpadów",
        "harmonogram"=>"Tygodniowy plan zadań", "dostawy"=>"Zadania, dostawy i terminy",
        "packing-list"=>"Dokumenty i etykiety wysyłkowe", "zamowienia"=>"Formularze i archiwum zamówień",
        "tds"=>"Karty techniczne produktów", "ppwr"=>"Dokumentacja opakowań",
        "calc-swm"=>"Kalkulator długości i inwentaryzacja bobin", "zapotrzebowanie"=>"Stany, zamówienia i wyliczanie braków", "magazyn"=>"Wspólne stany towarów i bobin dla modułów MES", _=>""
    };
    public MainWindow()
    {
        BuildLayout();
        var hwnd=WindowNative.GetWindowHandle(this);
        var win=AppWindow.GetFromWindowId(Win32Interop.GetWindowIdFromWindow(hwnd));
        var area=DisplayArea.GetFromWindowId(Win32Interop.GetWindowIdFromWindow(hwnd),DisplayAreaFallback.Nearest).WorkArea;
        int width=Math.Min(1360,Math.Max(800,area.Width-64));
        int height=Math.Min(850,Math.Max(600,area.Height-64));
        win.MoveAndResize(new RectInt32(area.X+(area.Width-width)/2,area.Y+(area.Height-height)/2,width,height));
        string icon=Path.Combine(AppContext.BaseDirectory,"emburn.ico");
        if(File.Exists(icon)) win.SetIcon(icon);
        Login();
    }
    private void BuildLayout()
    {
        Title=$"Emburn MES Desktop {DesktopVersion}";
        Root.RequestedTheme=ElementTheme.Light;
        Root.Background=Brush(Back);
        Root.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(252) });
        Root.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        Sidebar.Background=Brush(Navy);
        Sidebar.RowDefinitions.Add(new RowDefinition { Height=GridLength.Auto });
        Sidebar.RowDefinitions.Add(new RowDefinition { Height=new GridLength(1,GridUnitType.Star) });
        Sidebar.RowDefinitions.Add(new RowDefinition { Height=GridLength.Auto });
        var brand=new StackPanel { Orientation=Orientation.Horizontal, Spacing=12, Margin=new Thickness(18,26,12,24) };
        var mark=new Border { Width=44,Height=44,CornerRadius=new CornerRadius(12),Background=Brush(Blue),
            Child=new TextBlock { Text="E",FontSize=26,FontWeight=FontWeights.Bold,Foreground=Brush(Surface),
                HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center } };
        brand.Children.Add(mark);
        var word=new StackPanel { Spacing=1, VerticalAlignment=VerticalAlignment.Center };
        word.Children.Add(Text("EMBURN",19,true,Surface)); word.Children.Add(Text("MES DESKTOP 3.0",10,true,"A8C0D8"));
        brand.Children.Add(word); Sidebar.Children.Add(brand);
        Navigation.Margin=new Thickness(12,0,12,12);
        var navScroll=new ScrollViewer { Content=Navigation, VerticalScrollBarVisibility=ScrollBarVisibility.Auto };
        Grid.SetRow(navScroll,1); Sidebar.Children.Add(navScroll);
        var foot=new StackPanel { Spacing=4, Margin=new Thickness(18,16,18,22) };
        foot.Children.Add(Text($"EMBURN MES  /  PC {DesktopVersion}",10,true,"A8C0D8"));
        foot.Children.Add(Text("Aplikacja Windows",12,false,"C6D5E4"));
        var updates=new Button { Content="Sprawdź aktualizacje",HorizontalAlignment=HorizontalAlignment.Stretch };
        updates.Click+=async (_,_)=>await CheckDesktopUpdate(false);foot.Children.Add(updates);
        Grid.SetRow(foot,2); Sidebar.Children.Add(foot); Root.Children.Add(Sidebar);
        Body.RowDefinitions.Add(new RowDefinition { Height=GridLength.Auto });
        Body.RowDefinitions.Add(new RowDefinition { Height=new GridLength(1,GridUnitType.Star) });
        var top=new Grid { Background=Brush(Surface), Padding=new Thickness(28,14,24,14), ColumnSpacing=12 };
        top.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        top.ColumnDefinitions.Add(new ColumnDefinition { Width=GridLength.Auto });
        Breadcrumb.Text="MES  /  Panel główny"; Breadcrumb.FontSize=14; Breadcrumb.FontWeight=FontWeights.SemiBold;
        Breadcrumb.Foreground=Brush(Muted); Breadcrumb.VerticalAlignment=VerticalAlignment.Center;
        top.Children.Add(Breadcrumb);
        var user=new StackPanel { Orientation=Orientation.Horizontal,Spacing=12,VerticalAlignment=VerticalAlignment.Center };
        Account.FontSize=13; Account.Foreground=Brush(Muted); Account.VerticalAlignment=VerticalAlignment.Center;
        InboxButton.Click+=async (_,_)=>await ShowInbox();
        user.Children.Add(InboxButton);
        user.Children.Add(Account);
        var logout=new Button { Content="Wyloguj", CornerRadius=new CornerRadius(8) };
        logout.Click+=LogoutClick; user.Children.Add(logout);
        Grid.SetColumn(user,1); top.Children.Add(user); Body.Children.Add(top);
        Page.Margin=new Thickness(28,24,28,32);
        PageScroll.VerticalScrollBarVisibility=ScrollBarVisibility.Auto; PageScroll.Content=Page;
        Grid.SetRow(PageScroll,1); Body.Children.Add(PageScroll);
        Grid.SetColumn(Body,1); Root.Children.Add(Body); Content=Root;
    }
    private void Login()
    {
        CloseModuleWeb();
        current=""; Sidebar.Visibility=Visibility.Collapsed; Body.Children[0].Visibility=Visibility.Collapsed;
        Root.ColumnDefinitions[0].Width=new GridLength(0);
        Page.Children.Clear();
        var panel=new Grid { Width=920,MaxWidth=920,CornerRadius=new CornerRadius(20) };
        panel.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        panel.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        var gradient=new LinearGradientBrush { StartPoint=new Windows.Foundation.Point(0,0), EndPoint=new Windows.Foundation.Point(1,1) };
        gradient.GradientStops.Add(new GradientStop { Color=Color("142C46"),Offset=0 });
        gradient.GradientStops.Add(new GradientStop { Color=Color("2256A2"),Offset=1 });
        var left=new Grid { Background=gradient,Padding=new Thickness(30),CornerRadius=new CornerRadius(18,0,0,18),MinHeight=450 };
        left.RowDefinitions.Add(new RowDefinition { Height=GridLength.Auto });
        left.RowDefinitions.Add(new RowDefinition { Height=new GridLength(1,GridUnitType.Star) });
        left.RowDefinitions.Add(new RowDefinition { Height=GridLength.Auto });
        var brand=new StackPanel { Orientation=Orientation.Horizontal,Spacing=12 };
        brand.Children.Add(new Border { Width=42,Height=42,CornerRadius=new CornerRadius(11),Background=Brush("3674DA"),
            Child=new TextBlock { Text="E",FontSize=25,FontWeight=FontWeights.Bold,Foreground=Brush(Surface),
                HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center } });
        var brandText=new StackPanel { VerticalAlignment=VerticalAlignment.Center };
        brandText.Children.Add(Text("EMBURN",19,true,Surface)); brandText.Children.Add(Text("MES DESKTOP 3.0",10,true,"B8D5FF"));
        brand.Children.Add(brandText); left.Children.Add(brand);
        var intro=new StackPanel { Spacing=13,VerticalAlignment=VerticalAlignment.Center };
        intro.Children.Add(Text("SYSTEM PRODUKCYJNY",11,true,"B8D5FF"));
        intro.Children.Add(Text("Twoja przestrzeń pracy",32,true,Surface));
        intro.Children.Add(Text("Produkcja, planowanie i dokumenty firmowe w jednym miejscu.",16,false,"D9E7F7"));
        Grid.SetRow(intro,1); left.Children.Add(intro);
        var badge=new StackPanel { Orientation=Orientation.Horizontal,Spacing=8 };
        badge.Children.Add(Icon("\uE72E","B8D5FF",15)); badge.Children.Add(Text("Dostęp do firmowego MES",12,true,"B8D5FF"));
        Grid.SetRow(badge,2); left.Children.Add(badge); panel.Children.Add(left);
        var box=new StackPanel { Spacing=15,VerticalAlignment=VerticalAlignment.Center };
        box.Children.Add(Text("DOSTĘP DO SYSTEMU",11,true,Blue));
        box.Children.Add(Text("Logowanie",32,true));
        box.Children.Add(Text("Użyj swojego konta firmowego.",15,false,Muted));
        var email=new TextBox { PlaceholderText="adres@firma.pl",HorizontalAlignment=HorizontalAlignment.Stretch,
            CornerRadius=new CornerRadius(8,0,0,8),MinHeight=36 };
        string directoryFile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Emburn","MES3","login-emails.json");
        var addresses=new List<string>();
        try {
            if(File.Exists(directoryFile))
                addresses.AddRange((System.Text.Json.JsonSerializer.Deserialize<string[]>(File.ReadAllText(directoryFile))??Array.Empty<string>())
                    .Where(s=>!string.IsNullOrWhiteSpace(s)).Distinct(StringComparer.OrdinalIgnoreCase));
        } catch { }
        var accountPicker=new StackPanel { Spacing=5 };
        accountPicker.Children.Add(Text("E-mail",13,false,Muted));
        var emailRow=new Grid();
        emailRow.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        emailRow.ColumnDefinitions.Add(new ColumnDefinition { Width=GridLength.Auto });
        emailRow.Children.Add(email);
        var chooseAccount=new Button { Content=Icon("\uE70D",Muted,16),MinWidth=42,MinHeight=36,
            CornerRadius=new CornerRadius(0,8,8,0) };
        Microsoft.UI.Xaml.Automation.AutomationProperties.SetName(chooseAccount,"Wybierz konto");
        var accountList=new ListView { ItemsSource=addresses,IsItemClickEnabled=true,SelectionMode=ListViewSelectionMode.None,
            MaxHeight=300,Width=340 };
        var pickerContent=new StackPanel { Spacing=8,Padding=new Thickness(10) };
        pickerContent.Children.Add(Text("Wybierz konto",14,true));
        pickerContent.Children.Add(addresses.Count>0 ? accountList : Text("Brak zapisanych kont. Wpisz e-mail ręcznie.",13,false,Muted));
        var accountFlyout=new Flyout { Content=pickerContent };
        accountList.ItemClick+=(_,e)=> {
            if(e.ClickedItem is string address) { email.Text=address;accountFlyout.Hide(); }
        };
        chooseAccount.Flyout=accountFlyout;
        Grid.SetColumn(chooseAccount,1);emailRow.Children.Add(chooseAccount);accountPicker.Children.Add(emailRow);
        var pass=new PasswordBox { Header="Hasło",PlaceholderText="Wpisz hasło",CornerRadius=new CornerRadius(8) };
        var button=new Button { Content="Zaloguj się",HorizontalAlignment=HorizontalAlignment.Stretch,MinHeight=40,
            Style=(Style)Application.Current.Resources["AccentButtonStyle"],CornerRadius=new CornerRadius(8) };
        var status=Text("",13,false,"AD3030");
        box.Children.Add(accountPicker); box.Children.Add(pass); box.Children.Add(button); box.Children.Add(status);
        var right=new Border { Background=Brush(Surface),CornerRadius=new CornerRadius(0,18,18,0),
            Padding=new Thickness(32),Child=box };
        Grid.SetColumn(right,1); panel.Children.Add(right);
        panel.HorizontalAlignment=HorizontalAlignment.Center; panel.Margin=new Thickness(0,55,0,20);
        Page.Children.Add(panel);
        button.Click+=async (_,_)=> {
            button.IsEnabled=false; status.Text="Logowanie…";
            try {
                await client.SignIn(email.Text,pass.Password);
                // Tylko administrator może odczytać pełną listę kont.
                try {
                    var savedAddresses=new List<string>(addresses) { client.Email };
                    if(client.Role=="admin") {
                        var directory=await client.Rpc("mes2_admin_permissions") as System.Text.Json.Nodes.JsonObject;
                        var directoryAddresses=(directory?["users"] as System.Text.Json.Nodes.JsonArray ?? new())
                            .OfType<System.Text.Json.Nodes.JsonObject>().Select(u=>u["email"]?.ToString())
                            .Where(s=>!string.IsNullOrWhiteSpace(s)).Distinct().OrderBy(s=>s).ToArray();
                        savedAddresses.AddRange(directoryAddresses!);
                    }
                    Directory.CreateDirectory(Path.GetDirectoryName(directoryFile)!);
                    File.WriteAllText(directoryFile,System.Text.Json.JsonSerializer.Serialize(
                        savedAddresses.Where(s=>!string.IsNullOrWhiteSpace(s)).Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(s=>s)));
                } catch { }
                Sidebar.Visibility=Visibility.Visible; Body.Children[0].Visibility=Visibility.Visible;
                Root.ColumnDefinitions[0].Width=new GridLength(252);
                Account.Text=client.Email+" · "+RoleName(client.Role);
                _=RefreshInboxCount();
                await Show("Panel główny");
                _=CheckDesktopUpdate(true);
            } catch(Exception ex) { status.Text=ex.Message; }
            finally { button.IsEnabled=true; }
        };
    }
    private static string RoleName(string role) => role switch { "admin"=>"Administrator","owner"=>"Właściciel",_=>"Operator" };
    private async Task RefreshInboxCount()
    {
        try {
            var rows=await client.Rpc("mes2_inbox",new { p_read=false }) as JsonArray ?? new JsonArray();
            int unread=rows.OfType<JsonObject>().Count(x=>x["read_at"]==null || x["read_at"]?.ToString()=="");
            InboxButton.Content=$"Powiadomienia ({unread})";
        } catch { InboxButton.Content="Powiadomienia"; }
    }
    private async Task ShowInbox()
    {
        if(Root.XamlRoot==null)return;
        JsonArray rows;
        try { rows=await client.Rpc("mes2_inbox",new { p_read=false }) as JsonArray ?? new JsonArray(); }
        catch(Exception ex) {
            await new ContentDialog { XamlRoot=Root.XamlRoot,Title="Powiadomienia",Content=ex.Message,CloseButtonText="Zamknij" }.ShowAsync();
            return;
        }
        int unread=rows.OfType<JsonObject>().Count(x=>x["read_at"]==null || x["read_at"]?.ToString()=="");
        InboxButton.Content=$"Powiadomienia ({unread})";
        var list=new StackPanel { Spacing=8 };
        ContentDialog? dialog=null;
        var actions=new StackPanel { Orientation=Orientation.Horizontal,Spacing=8 };
        var markAll=new Button { Content="Oznacz wszystkie przeczytane" };
        actions.Children.Add(markAll); list.Children.Add(actions);
        if(rows.Count==0)list.Children.Add(Text("Brak powiadomień.",14,false,Muted));
        foreach(var value in rows.OfType<JsonObject>()) {
            string id=value["id"]?.ToString()??"",message=value["message"]?.ToString()??"Powiadomienie";
            string created=value["created_at"]?.ToString()??"";
            bool isRead=!string.IsNullOrEmpty(value["read_at"]?.ToString());
            var item=new StackPanel { Spacing=6 };
            item.Children.Add(Text(message,14,!isRead));
            if(DateTimeOffset.TryParse(created,out var timestamp))item.Children.Add(Text(timestamp.ToLocalTime().ToString("dd.MM.yyyy, HH:mm"),12,false,Muted));
            var rowActions=new StackPanel { Orientation=Orientation.Horizontal,Spacing=8 };
            if(!isRead) {
                var read=new Button { Content="Oznacz przeczytane" };
                read.Click+=async (_,_)=>{dialog?.Hide();try{await client.Rpc("mes2_inbox_action",new { p_action="read",p_id=id });await RefreshInboxCount();await ShowInbox();}catch(Exception ex){await new ContentDialog { XamlRoot=Root.XamlRoot,Title="Nie udało się oznaczyć powiadomienia",Content=ex.Message,CloseButtonText="Zamknij" }.ShowAsync();}};
                rowActions.Children.Add(read);
            }
            var remove=new Button { Content="Usuń",Foreground=Brush("A52D32") };
            remove.Click+=async (_,_)=>{dialog?.Hide();try{await client.Rpc("mes2_inbox_action",new { p_action="delete",p_id=id });await RefreshInboxCount();await ShowInbox();}catch(Exception ex){await new ContentDialog { XamlRoot=Root.XamlRoot,Title="Nie udało się usunąć powiadomienia",Content=ex.Message,CloseButtonText="Zamknij" }.ShowAsync();}};
            rowActions.Children.Add(remove);item.Children.Add(rowActions);
            list.Children.Add(new Border { Background=Brush(isRead?"FFFFFF":"F1F6FC"),BorderBrush=Brush(Line),
                BorderThickness=new Thickness(1),CornerRadius=new CornerRadius(10),Padding=new Thickness(12),Child=item });
        }
        dialog=new ContentDialog { XamlRoot=Root.XamlRoot,Title="Powiadomienia",CloseButtonText="Zamknij",
            Content=new ScrollViewer { Content=list,MaxHeight=560,VerticalScrollBarVisibility=ScrollBarVisibility.Auto } };
        markAll.Click+=async (_,_)=>{dialog.Hide();try{await client.Rpc("mes2_inbox_action",new { p_action="read_all",p_id=(string?)null });await RefreshInboxCount();await ShowInbox();}catch(Exception ex){await new ContentDialog { XamlRoot=Root.XamlRoot,Title="Nie udało się oznaczyć powiadomień",Content=ex.Message,CloseButtonText="Zamknij" }.ShowAsync();}};
        await dialog.ShowAsync();
    }
    private async void LogoutClick(object sender,RoutedEventArgs e) { await client.SignOut(); Login(); }
    private void NavButton(string name,string glyph)
    {
        bool selected=current==name;
        var line=new StackPanel { Orientation=Orientation.Horizontal,Spacing=12,VerticalAlignment=VerticalAlignment.Center };
        line.Children.Add(Icon(glyph,selected?Surface:"BFD0E3"));
        line.Children.Add(Text(name,14,true,selected?Surface:"DDE7F1"));
        var button=new Button { Content=line,HorizontalAlignment=HorizontalAlignment.Stretch,
            HorizontalContentAlignment=HorizontalAlignment.Left,Padding=new Thickness(12,11,8,11),
            BorderThickness=new Thickness(0),CornerRadius=new CornerRadius(9),
            Background=Brush(selected?Blue:Navy) };
        button.Click+=async (_,_)=> { if(current!=name) await Show(name); };
        Navigation.Children.Add(button);
    }
    private void BuildNav()
    {
        Navigation.Children.Clear(); NavButton("Panel główny","\uE80F");
        string[] groups={"PRODUKCJA","PLANOWANIE","DOKUMENTY","NARZĘDZIA"};
        int[][] indexes={new[]{0,1,2,3,4,5},new[]{6,7,13},new[]{8,9,10,11,14},new[]{12,15,16}};
        for(int g=0;g<groups.Length;g++) {
            var visible=indexes[g].Select(i=>modules[i]).Where(m=>m.Id=="magazyn" || client.Permissions.Contains("module."+m.Id+".access")).ToList();
            if(visible.Count==0) continue;
            Navigation.Children.Add(new TextBlock { Text=groups[g],FontSize=10,FontWeight=FontWeights.SemiBold,
                Foreground=Brush("A8C0D8"),Margin=new Thickness(12,18,0,5) });
            foreach(var m in visible) NavButton(m.Name,Glyph(m.Id));
        }
        if(client.Role=="admin") {
            Navigation.Children.Add(new TextBlock { Text="ZARZĄDZANIE",FontSize=10,
                FontWeight=FontWeights.SemiBold,Foreground=Brush("A8C0D8"),Margin=new Thickness(12,18,0,5) });
            NavButton("Administracja","\uE713");
        }
    }
    private StackPanel DashboardSection(string title,string? subtitle=null)
    {
        var section=new StackPanel { Spacing=10 };
        var heading=new StackPanel { Spacing=3 };
        heading.Children.Add(Text(title,19,true));
        if(!string.IsNullOrWhiteSpace(subtitle))heading.Children.Add(Text(subtitle,13,false,Muted));
        section.Children.Add(heading);
        return section;
    }
    private void DashboardMetric(Grid grid,int column,string value,string label)
    {
        var body=new StackPanel { Spacing=3 };
        body.Children.Add(Text(value,26,true,"FFFFFF"));
        body.Children.Add(Text(label,12,false,"C7DAF4"));
        Grid.SetColumn(body,column);grid.Children.Add(body);
    }

    private Button DashboardLink(UIElement content,string name)
    {
        var button=new Button {
            Content=content,HorizontalAlignment=HorizontalAlignment.Stretch,
            HorizontalContentAlignment=HorizontalAlignment.Stretch,Padding=new Thickness(12,7,12,7),
            Background=Brush("F5F8FC"),Foreground=Brush(Ink),BorderThickness=new Thickness(0),
            CornerRadius=new CornerRadius(8)
        };
        button.Resources["ButtonBackgroundPointerOver"]=Brush("E8F1FF");
        button.Resources["ButtonBackgroundPressed"]=Brush("D9E8FF");
        button.Click+=async (_,_)=>await Show(name);
        return button;
    }

    private Border DashboardIcon(string id)
    {
        return new Border { Width=42,Height=42,CornerRadius=new CornerRadius(12),Background=Brush("EAF1FB"),
            Child=new FontIcon { Glyph=Glyph(id),FontFamily=new FontFamily("Segoe Fluent Icons"),FontSize=19,
                Foreground=Brush(Blue),HorizontalAlignment=HorizontalAlignment.Center,VerticalAlignment=VerticalAlignment.Center } };
    }
    private void DashboardGroup(string title,IReadOnlyList<(string Id,string Name,string Rpc)> items,
        IReadOnlyDictionary<string,DashboardState> states)
    {
        if(items.Count==0)return;
        var section=DashboardSection(title);
        int columns=Root.ActualWidth>=1160?3:Root.ActualWidth>=850?2:1;
        var grid=new Grid { ColumnSpacing=10,RowSpacing=10 };
        for(int i=0;i<columns;i++)grid.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        for(int i=0;i<(items.Count+columns-1)/columns;i++)grid.RowDefinitions.Add(new RowDefinition { Height=GridLength.Auto });
        for(int i=0;i<items.Count;i++) {
            var module=items[i];var state=states[module.Id];
            var copy=new StackPanel { Spacing=7,VerticalAlignment=VerticalAlignment.Center };
            var top=new StackPanel { Orientation=Orientation.Horizontal,Spacing=10,VerticalAlignment=VerticalAlignment.Center };
            top.Children.Add(DashboardIcon(module.Id));top.Children.Add(Text(module.Name,14,true));copy.Children.Add(top);
            copy.Children.Add(Text(state.Detail,12,false,Muted));
            var button=new Button { Content=copy,Padding=new Thickness(13),MinHeight=82,
                HorizontalAlignment=HorizontalAlignment.Stretch,HorizontalContentAlignment=HorizontalAlignment.Left,
                Background=Brush(Surface),BorderBrush=Brush(Line),BorderThickness=new Thickness(1),CornerRadius=new CornerRadius(12) };
            button.Click+=async (_,_)=>await Show(module.Name);
            Grid.SetColumn(button,i%columns);Grid.SetRow(button,i/columns);grid.Children.Add(button);
        }
        section.Children.Add(grid);Page.Children.Add(section);
    }
    private bool CanViewTeam => client.Role is "admin" or "owner";
    private string ScopeFile => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "Emburn","MES3","scope-"+Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
            System.Text.Encoding.UTF8.GetBytes(client.Email.Trim().ToLowerInvariant())))+".txt");
    private bool TeamTasks {
        get { if(!CanViewTeam)return false; try{return File.ReadAllText(ScopeFile)=="all";}catch(IOException){return false;}catch(UnauthorizedAccessException){return false;} }
        set { if(!CanViewTeam)return;Directory.CreateDirectory(Path.GetDirectoryName(ScopeFile)!);File.WriteAllText(ScopeFile,value?"all":"mine"); }
    }
    private async Task Dashboard()
    {
        var visible=modules.Where(m=>m.Id=="magazyn" || client.Permissions.Contains("module."+m.Id+".access")).ToList();
        var byId=visible.ToDictionary(m=>m.Id);
        var requests=new Dictionary<string,string>();
        if(visible.Any(m=>m.Id is "bobina" or "pakowanie" or "klejenie" or "hala"))requests["production"]="mes2_hall_snapshot";
        if(byId.ContainsKey("harmonogram"))requests["plan"]="mes2_schedule_snapshot";
        if(byId.ContainsKey("dostawy"))requests["office"]="mes2_office_snapshot";
        if(byId.ContainsKey("karta"))requests["card"]="mes2_card_snapshot";
        if(byId.ContainsKey("atm"))requests["atm"]="mes2_atm_snapshot";
        if(byId.ContainsKey("packing-list"))requests["packing"]="mes2_packing_list_snapshot";
        var loaded=await Task.WhenAll(requests.Select(async request=> {
            try { return (Key:request.Key,Snapshot:new DashboardSnapshot(await client.Rpc(request.Value),true)); }
            catch { return (Key:request.Key,Snapshot:new DashboardSnapshot(null,false)); }
        }));
        if(current!="Panel główny")return;
        var snapshots=loaded.ToDictionary(item=>item.Key,item=>item.Snapshot);
        var states=visible.ToDictionary(m=>m.Id,m=>new DashboardState("unknown","Brak podsumowania",
            "Ten moduł nie udostępnia jeszcze wspólnego podsumowania na pulpicie."));
        int openOrders=0;
        double wipPacking=0,wipGlue=0;
        bool productionAvailable=snapshots.TryGetValue("production",out var productionSnapshot)&&productionSnapshot.Ok;
        DashboardState Info(string detail)=>new("info","Stan procesu",detail);
        DashboardState Checked(bool action,string detail)=>new(action?"action":"clear",action?"Do sprawdzenia":"Bez zaległości",detail);
        string Fmt(double value)=>Math.Round(value).ToString("N0",System.Globalization.CultureInfo.GetCultureInfo("pl-PL"));
        if(productionAvailable && productionSnapshot!=null) {
            var production=productionSnapshot;
            var orders=(production.Value?["orders"] as JsonArray ?? new JsonArray()).OfType<JsonObject>()
                .Where(order=>(bool?)order["closed"]!=true && order["deleted_at"]==null).ToArray();
            openOrders=orders.Length;
            wipPacking=orders.Sum(order=>Math.Max(0,Number(order["roll"])-Number(order["packed"])-Number(order["shortage"])));
            wipGlue=orders.Sum(order=>Math.Max(0,Number(order["packed"])-Number(order["glued"])));
            string openText=orders.Length==1?"otwarte zlecenie":orders.Length<5?"otwarte zlecenia":"otwartych zleceń";
            if(states.ContainsKey("bobina"))states["bobina"]=Info($"{orders.Length} {openText}.");
            if(states.ContainsKey("pakowanie"))states["pakowanie"]=Info($"{Fmt(wipPacking)} szt. WIP oczekuje na pakowanie.");
            if(states.ContainsKey("klejenie"))states["klejenie"]=Info($"{Fmt(wipGlue)} szt. WIP oczekuje na klejenie.");
            if(states.ContainsKey("hala"))states["hala"]=Info($"{orders.Length} {openText} · {Fmt(wipPacking+wipGlue)} szt. WIP.");
        }
        var today=DateOnly.FromDateTime(DateTime.Today);
        bool team=TeamTasks;
        DashboardState AssignmentState(string key,string failure) {
            if(!snapshots.TryGetValue(key,out var loadedSnapshot)||!loadedSnapshot.Ok)return new("unknown","Brak podsumowania",failure);
            var assignments=loadedSnapshot.Value?["payload"]?["assignments"] as JsonArray;
            if(assignments==null)return new("unknown","Brak podsumowania","Nie udało się odczytać zadań.");
            int overdue=0,undated=0,dueToday=0;
            string alias=loadedSnapshot.Value?["task_alias"]?.ToString()?.Trim()??"";
            foreach(var task in assignments.OfType<JsonObject>()) {
                string who=task["employee"]?.ToString()?.Trim()??"";
                if(!team && (who.Length==0 || !(who.Equals(client.Email.Trim(),StringComparison.OrdinalIgnoreCase)
                    || who.Equals(alias,StringComparison.OrdinalIgnoreCase)
                    || (client.Email.Equals("kasia@emburn.pl",StringComparison.OrdinalIgnoreCase)
                        && who.Equals("Katarzyna",StringComparison.OrdinalIgnoreCase)))))continue;
                if((bool?)task["completed"]==true)continue;
                if(!DateOnly.TryParseExact(task["date"]?.ToString(),"yyyy-MM-dd",
                    System.Globalization.CultureInfo.InvariantCulture,System.Globalization.DateTimeStyles.None,out var due)) {
                    undated++;
                    continue;
                }
                if(due>today)continue;
                if(due<today)overdue++;else dueToday++;
            }
            int count=overdue+undated+dueToday;
            string detail=count==0?"Brak zaległych zadań i zadań na dziś.":
                string.Join(" · ",new[]{overdue>0?$"{overdue} po terminie":null,undated>0?$"{undated} bez terminu":null,dueToday>0?$"{dueToday} na dziś":null}.Where(part=>part!=null));
            return Checked(count>0,detail);
        }
        if(states.ContainsKey("harmonogram"))states["harmonogram"]=AssignmentState("plan","Nie udało się odczytać planu produkcji.");
        if(states.ContainsKey("dostawy"))states["dostawy"]=AssignmentState("office","Nie udało się odczytać zadań biurowych.");
        DashboardState TodayEntries(string key,string moduleName) {
            if(!snapshots.TryGetValue(key,out var loadedSnapshot)||!loadedSnapshot.Ok)return new("unknown","Brak podsumowania",$"Nie udało się odczytać {moduleName}.");
            var entries=loadedSnapshot.Value?["entries"] as JsonArray;
            if(entries==null)return new("unknown","Brak podsumowania",$"Nie udało się odczytać {moduleName}.");
            int count=entries.OfType<JsonObject>().Count(entry=>DateOnly.TryParse((entry["date"]??entry["day"])?.ToString(),out var date)&&date==today);
            return Info($"{count} { (count==1?"wpis dodany":count<5?"wpisy dodane":"wpisów dodanych") } dzisiaj.");
        }
        if(states.ContainsKey("karta"))states["karta"]=TodayEntries("card","Karty pracy");
        if(states.ContainsKey("atm"))states["atm"]=TodayEntries("atm","wpisów ATM");
        if(states.ContainsKey("packing-list")) {
            if(!snapshots.TryGetValue("packing",out var packing)||!packing.Ok)states["packing-list"]=new("unknown","Brak podsumowania","Nie udało się odczytać dokumentów Packing List.");
            else {
                var docs=packing.Value?["shared"]?["docs"] as JsonArray;
                if(docs==null)states["packing-list"]=new("unknown","Brak podsumowania","Nie udało się odczytać dokumentów Packing List.");
                else {
                    int drafts=docs.OfType<JsonObject>().Count(document=>document["status"]?.ToString()=="roboczy");
                    states["packing-list"]=Checked(drafts>0,drafts>0?$"{drafts} dokumentów roboczych.":"Brak dokumentów roboczych.");
                }
            }
        }
        if(states.ContainsKey("magazyn"))states["magazyn"]=new("unknown","W budowie","Podgląd importu jest lokalny; wspólny zapis i historia importów są w budowie.");

        var actionable=visible.Where(module=>states[module.Id].Kind=="action").ToArray();
        var greeting=new Grid { ColumnSpacing=16 };
        greeting.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        greeting.ColumnDefinitions.Add(new ColumnDefinition { Width=GridLength.Auto });
        var welcome=new StackPanel { Spacing=5 };
        welcome.Children.Add(Text("PANEL GŁÓWNY · CENTRUM PRACY",10,true,Blue));
        welcome.Children.Add(Text("Dzień dobry",27,true));
        welcome.Children.Add(Text("Szybki przegląd produkcji, planowania i dokumentów.",14,false,Muted));
        greeting.Children.Add(welcome);
        var live=new Border { Background=Brush("E7F5EF"),BorderBrush=Brush("C7E8D7"),BorderThickness=new Thickness(1),
            CornerRadius=new CornerRadius(9),Padding=new Thickness(12,8,12,8),VerticalAlignment=VerticalAlignment.Center,
            Child=Text("●  Środowisko firmowe · Aktywne",12,true,"16734B") };
        Grid.SetColumn(live,1);greeting.Children.Add(live);Page.Children.Add(greeting);

        var flow=new StackPanel { Spacing=6 };
        var heading=new Grid();
        heading.Children.Add(Text("Etapy produkcji",18,true));
        if(byId.TryGetValue("hala",out var hallModule)) {
            var hall=DashboardLink(Text("Otwórz Halę  →",12,true,Blue),hallModule.Name);
            hall.HorizontalAlignment=HorizontalAlignment.Right;
            hall.Padding=new Thickness(9,4,9,4);
            heading.Children.Add(hall);
        }
        flow.Children.Add(heading);
        var stageData=new[]{("bobina","01","Bobina",productionAvailable?Fmt(openOrders)+" zlec.":"—"),
            ("pakowanie","02","Pakowanie",productionAvailable?Fmt(wipPacking)+" szt.":"—"),
            ("klejenie","03","Klejenie",productionAvailable?Fmt(wipGlue)+" szt.":"—")};
        foreach(var data in stageData) {
            var row=new Grid { ColumnSpacing=10 };
            foreach(var width in new[]{GridLength.Auto,new GridLength(1,GridUnitType.Star),GridLength.Auto,GridLength.Auto})
                row.ColumnDefinitions.Add(new ColumnDefinition { Width=width });
            var number=new Border { Background=Brush("E1ECFF"),CornerRadius=new CornerRadius(6),
                Padding=new Thickness(7,4,7,4),Child=Text(data.Item2,11,true,Blue) };
            row.Children.Add(number);
            bool allowed=byId.TryGetValue(data.Item1,out var module);
            var cells=new[]{Text(data.Item3,14,true),Text(data.Item4,13,true,Muted),Text(allowed?"→":"",14,true,Blue)};
            for(int i=0;i<cells.Length;i++){
                cells[i].VerticalAlignment=VerticalAlignment.Center;
                Grid.SetColumn(cells[i],i+1);row.Children.Add(cells[i]);
            }
            if(allowed)flow.Children.Add(DashboardLink(row,module.Name));
            else flow.Children.Add(new Border { Padding=new Thickness(12,7,12,7),Child=row });
        }
        var attention=new StackPanel { Spacing=7 };
        if(CanViewTeam && (byId.ContainsKey("harmonogram")||byId.ContainsKey("dostawy"))){
            var scopes=new StackPanel { Orientation=Orientation.Horizontal,Spacing=4 };
            foreach(bool all in new[]{false,true}){
                var option=new Button { Content=all?"Wszystkie zadania":"Moje zadania",CornerRadius=new CornerRadius(7),
                    Padding=new Thickness(12,7,12,7),Background=Brush(team==all?Blue:"EDF3FC"),
                    Foreground=Brush(team==all?"FFFFFF":Ink),BorderThickness=new Thickness(0) };
                option.Click+=async (_,_)=>{
                    if(all==team)return;
                    try{TeamTasks=all;}catch(Exception){attention.Children.Add(Text("Nie można zapisać ustawienia widoku.",12,false,"AD3030"));return;}
                    await Show("Panel główny");
                };
                scopes.Children.Add(option);
            }
            attention.Children.Add(scopes);
        }
        attention.Children.Add(Text(actionable.Length>0?$"Sprawy do sprawdzenia  ·  {actionable.Length}":"Brak pilnych spraw",17,true));
        foreach(var module in actionable)attention.Children.Add(DashboardReviewRow(module,states[module.Id]));
        var attentionCard=Card(attention,"FFFFFF",16);

        var metrics=new StackPanel { Spacing=12,VerticalAlignment=VerticalAlignment.Center };
        metrics.Children.Add(Text("Przepływ zleceń",19,true,"FFFFFF"));
        var metricGrid=new Grid { ColumnSpacing=10 };
        for(int i=0;i<3;i++)metricGrid.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        DashboardMetric(metricGrid,0,productionAvailable?Fmt(openOrders):"—","Otwarte zlecenia");
        DashboardMetric(metricGrid,1,productionAvailable?Fmt(wipPacking):"—","Do pakowania");
        DashboardMetric(metricGrid,2,productionAvailable?Fmt(wipGlue):"—","Do klejenia");
        metrics.Children.Add(metricGrid);
        double total=wipPacking+wipGlue;
        if(productionAvailable && total>0) {
            int percent=(int)Math.Round(100*wipPacking/total);
            var bar=new Grid { Height=7,CornerRadius=new CornerRadius(3.5),Background=Brush("94BFFF") };
            bar.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(wipPacking/total,GridUnitType.Star) });
            bar.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(wipGlue/total,GridUnitType.Star) });
            bar.Children.Add(new Border { Background=Brush("37D6C1") });
            metrics.Children.Add(bar);
            var legend=new Grid();
            legend.Children.Add(Text($"●  Pakowanie  {percent}%",12,true,"68E9D1"));
            var glue=Text($"●  Klejenie  {100-percent}%",12,true,"B1D0FF");
            glue.HorizontalAlignment=HorizontalAlignment.Right;legend.Children.Add(glue);
            metrics.Children.Add(legend);
        } else metrics.Children.Add(Text(productionAvailable?"Brak półproduktów w kolejce":"Dane produkcyjne niedostępne",13,false,"C7DAF4"));
        var summaryCard=Card(metrics,"153459",22);
        var topGrid=new Grid { ColumnSpacing=12, RowSpacing=12 };
        int summaryColumns=Root.ActualWidth>=1100?2:1;
        for(int i=0;i<summaryColumns;i++)topGrid.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        for(int i=0;i<(summaryColumns==1?3:2);i++)topGrid.RowDefinitions.Add(new RowDefinition { Height=GridLength.Auto });
        var summaryCards=new FrameworkElement[]{summaryCard,Card(flow,"FFFFFF",16),attentionCard};
        for(int i=0;i<summaryCards.Length;i++) {
            Grid.SetColumn(summaryCards[i],i%summaryColumns);
            Grid.SetRow(summaryCards[i],i/summaryColumns);
            topGrid.Children.Add(summaryCards[i]);
        }
        Grid.SetColumnSpan(attentionCard,summaryColumns);
        Page.Children.Add(topGrid);

        DashboardGroup("Planowanie i magazyn",new[]{"harmonogram","dostawy","magazyn"}.Where(byId.ContainsKey).Select(id=>byId[id]).ToArray(),states);
        DashboardGroup("Pozostałe obszary pracy",new[]{"karta","atm"}.Where(byId.ContainsKey).Select(id=>byId[id]).ToArray(),states);
        DashboardGroup("Dokumenty",new[]{"packing-list","zamowienia","tds","ppwr","e-order"}.Where(byId.ContainsKey).Select(id=>byId[id]).ToArray(),states);
        DashboardGroup("Narzędzia i planowanie",new[]{"box-paleta","calc-swm","zapotrzebowanie"}.Where(byId.ContainsKey).Select(id=>byId[id]).ToArray(),states);
        Page.Children.Add(Text($"Dostępne moduły: {visible.Count}  ·  Dane odczytano {DateTime.Now.ToString("HH:mm",System.Globalization.CultureInfo.GetCultureInfo("pl-PL"))}  ·  Połączenie firmowe",11,false,Muted));
    }
    private Button DashboardReviewRow((string Id,string Name,string Rpc) module,DashboardState state)
    {
        var row=new Grid { ColumnSpacing=12 };
        row.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
        row.ColumnDefinitions.Add(new ColumnDefinition { Width=GridLength.Auto });
        row.ColumnDefinitions.Add(new ColumnDefinition { Width=GridLength.Auto });
        var label=Text(module.Name,14,true);
        label.VerticalAlignment=VerticalAlignment.Center;row.Children.Add(label);
        var badge=new Border { Background=Brush("FFF0D5"),CornerRadius=new CornerRadius(6),
            Padding=new Thickness(10,5,10,5),Child=Text(state.Detail,12,true,"884700") };
        Grid.SetColumn(badge,1);row.Children.Add(badge);
        var arrow=Text("→",16,true,Blue);
        arrow.VerticalAlignment=VerticalAlignment.Center;
        Grid.SetColumn(arrow,2);row.Children.Add(arrow);
        return DashboardLink(row,module.Name);
    }
    private async Task Show(string name)
    {
        CloseModuleWeb();
        current=name; BuildNav(); Breadcrumb.Text="MES  /  "+name;
        Page.Children.Clear(); PageScroll.ChangeView(null,0,null,true);
        if(name=="Panel główny") {
            try { await Dashboard(); }
            catch(Exception ex) {
                if(current==name) {
                    Page.Children.Clear();
                    var error=DashboardSection("Nie udało się otworzyć pulpitu","Możesz spróbować ponownie.");
                    error.Children.Add(Text(ex.Message,13,false,"AD3030"));
                    var retry=new Button { Content="Odśwież pulpit",HorizontalAlignment=HorizontalAlignment.Left };
                    retry.Click+=async (_,_)=>await Show("Panel główny");
                    error.Children.Add(retry);Page.Children.Add(error);
                }
            }
            return;
        }
        if(name=="Administracja" && client.Role=="admin") {
            Page.Children.Add(Text("Administracja",32,true));
            await ShowWebModule("administracja",name); return;
        }
        var m2=modules.FirstOrDefault(m=>m.Name==name);
        if(string.IsNullOrEmpty(m2.Id)) return;
        var heading=new StackPanel { Spacing=5 };
        heading.Children.Add(Text("OBSZAR PRACY",11,true,Blue));
        heading.Children.Add(Text(name,32,true));
        heading.Children.Add(Text(Description(m2.Id),15,false,Muted));
        Page.Children.Add(heading);
        if(m2.Id=="calc-swm") { await ShowWorkspace(m2.Id,name); return; }
        if(m2.Id is "bobina" or "pakowanie" or "klejenie" or "hala" or "karta" or "atm" or
            "harmonogram" or "dostawy" or "packing-list" or "zamowienia" or "tds" or "ppwr" or "zapotrzebowanie" or "e-order" or "box-paleta" or "magazyn") {
            await ShowWebModule(m2.Id,name); return;
        }
        var bar=new StackPanel { Orientation=Orientation.Horizontal, Spacing=10 };
        var reload=new Button { Content="Odśwież dane" }; reload.Click+=async (_,_)=>await Show(name); bar.Children.Add(reload);
        if(m2.Id=="bobina" && client.Permissions.Contains("bobina.order.manage")) {
            var add=new Button { Content="Dodaj zlecenie" };
            add.Click+=async (_,_)=>await EditOrder(null);
            bar.Children.Add(add);
        }
        if(m2.Id is "bobina" or "pakowanie" or "klejenie" && client.Permissions.Contains(m2.Id+".entry.add")) {
            var add=new Button { Content="Dodaj wpis" };
            add.Click+=async (_,_)=>await AddEntry(m2.Id,name);
            bar.Children.Add(add);
        }
        Page.Children.Add(bar);
        var loading=Text("Pobieranie danych…"); Page.Children.Add(loading);
        try {
            JsonNode? data=m2.Id=="bobina" ? await client.Orders() :
                await client.Rpc(m2.Rpc, m2.Id is "tds" or "zamowienia" ? new { p_module=m2.Id } : null);
            if(current!=name || loading.Parent==null) return;
            Page.Children.Remove(loading);
            if(m2.Id=="hala" && data is JsonObject hall) {
                var orders=hall["orders"] as JsonArray ?? new JsonArray();
                double Sum(string k)=>orders.Sum(o=>Number(o?[k]));
                Page.Children.Add(Text("Rolki: "+Sum("roll").ToString("N0")+"   ·   Spakowano: "+Sum("packed").ToString("N0")+"   ·   Sklejono: "+Sum("glued").ToString("N0"),18,true));
                Page.Children.Add(Text("WIP 1: "+(Sum("roll")-Sum("packed")-Sum("shortage")).ToString("N0")+"   ·   WIP 2: "+(Sum("packed")-Sum("glued")).ToString("N0")));
            }
            if(data is JsonArray array) {
                RenderTable("Zlecenia",array,m2.Id=="bobina");
                if(m2.Id=="bobina" && (client.Permissions.Contains("bobina.entry.read_all")||client.Permissions.Contains("bobina.entry.read_own"))) {
                    var entries=await client.BobinaEntries();
                    if(current==name && Page.Children.Count>0) RenderTable("Wpisy produkcyjne",entries,false);
                }
            }
            else if(data is JsonObject obj) {
                foreach(var pair in obj) {
                    if(pair.Value is JsonArray a && a.Count>0) RenderTable(Labels.GetValueOrDefault(pair.Key,pair.Key),a,false);
                    else if(pair.Value is JsonObject nested)
                        foreach(var p in nested) if(p.Value is JsonArray sub && sub.Count>0) RenderTable(p.Key,sub,false);
                }
            }
        } catch(Exception ex) { if(loading.Parent!=null) loading.Text="Nie udało się pobrać danych. "+ex.Message; else Page.Children.Add(Text("Nie udało się pobrać danych. "+ex.Message,14,false,"AD3030")); }
    }
    private static double Number(JsonNode? n) => double.TryParse(n?.ToString(),
        System.Globalization.NumberStyles.Float,System.Globalization.CultureInfo.InvariantCulture,out var v)?v:0;
    private async Task AddEntry(string stage,string pageName)
    {
        try {
            JsonNode? snapshot=stage=="bobina"?await client.Orders():
                await client.Rpc(stage=="pakowanie"?"mes2_packing_snapshot":"mes2_glue_snapshot");
            var orders=(snapshot as JsonArray ?? (snapshot as JsonObject)?["orders"] as JsonArray ?? new JsonArray())
                .OfType<JsonObject>().Where(o=>(bool?)o["closed"]!=true && o["id"]!=null).ToList();
            var choice=new ComboBox { Header="Zlecenie", HorizontalAlignment=HorizontalAlignment.Stretch };
            foreach(var o in orders) choice.Items.Add(new ComboBoxItem { Content=o["name"]?.ToString(), Tag=o });
            if(choice.Items.Count==0) throw new InvalidOperationException("Brak otwartych zleceń.");
            choice.SelectedIndex=0;
            var day=new CalendarDatePicker { Header="Data", Date=DateTimeOffset.Now };
            var shift=new ComboBox { Header="Zmiana", ItemsSource=new[]{"1","2","3"}, SelectedIndex=0 };
            var machine=new TextBox { Header="Maszyna" };
            var produced=new TextBox { Header=stage=="pakowanie"?"Spakowano [szt.]":"Wykonano [szt.]", Text="0" };
            var waste=new TextBox { Header=stage=="bobina"?"Odpad [szt.]":"Braki rolek / odpad okładek [szt.]", Text="0" };
            var cartons=new TextBox { Header="Odpad kartoników [szt.]", Text="0" };
            var filters=new TextBox { Header="Odpad filtrów [szt.]", Text="0" };
            var display=new TextBox { Header="Odpad display [szt.]", Text="0" };
            var hours=new TextBox { Header="Czas pracy [h]", Text="8" };
            var down=new TextBox { Header="Przestój [min]", Text="0" };
            var paper=new TextBox { Header="Papier" };
            var cap=new TextBox { Header="Pojemność bobiny [m]", Text="0" };
            var length=new TextBox { Header="Długość rolki [m]", Text="0" };
            var resume=new TextBox { Header="Numer bobiny do wznowienia (opcjonalnie)" };
            var done=new CheckBox { Content="Bobina zakończona" };
            var reason=new TextBox { Header="Przyczyna odpadu" };
            var downReason=new TextBox { Header="Przyczyna przestoju" };
            var notes=new TextBox { Header="Uwagi", AcceptsReturn=true };
            void Material() {
                if(choice.SelectedItem is ComboBoxItem item && item.Tag is JsonObject o) {
                    paper.Text=o["paper"]?.ToString()??"";
                    cap.Text=o["capacity"]?.ToString()??"0";
                    length.Text=o["roll_length"]?.ToString()??o["length"]?.ToString()??"0";
                }
            }
            choice.SelectionChanged+=(_,_)=>Material(); Material();
            var form=new StackPanel { Spacing=10, MinWidth=380 };
            foreach(var c in new UIElement[]{choice,day,shift}) form.Children.Add(c);
            if(stage=="bobina") { foreach(var c in new UIElement[]{machine,paper,cap,length,resume,done}) form.Children.Add(c); }
            else form.Children.Add(Text("Pracownik: "+client.Email));
            form.Children.Add(produced); form.Children.Add(waste);
            if(stage!="bobina") form.Children.Add(cartons);
            if(stage=="klejenie") { form.Children.Add(filters); form.Children.Add(display); }
            if(stage!="bobina") form.Children.Add(hours);
            form.Children.Add(down); form.Children.Add(reason);
            if(stage=="bobina") form.Children.Add(downReason);
            form.Children.Add(notes);
            var error=Text(""); form.Children.Add(error);
            int Integer(TextBox b) => int.TryParse(b.Text,out int n)&&n>=0?n:-1;
            double Decimal(TextBox b) => double.TryParse(b.Text,out double n)&&double.IsFinite(n)&&n>=0?n:-1;
            bool Valid() => choice.SelectedItem!=null && day.Date!=null && Integer(produced)>=0 && Integer(waste)>=0 &&
                Integer(down)>=0 && (stage=="bobina" ? !string.IsNullOrWhiteSpace(machine.Text)&&Decimal(cap)>0&&Decimal(length)>0 :
                Decimal(hours)>0&&Decimal(hours)<=16&&Integer(down)<=Decimal(hours)*60&&Integer(cartons)>=0) &&
                (stage!="klejenie"||Integer(filters)>=0&&Integer(display)>=0);
            var dialog=new ContentDialog { XamlRoot=Root.XamlRoot, Title="Nowy wpis · "+pageName,
                Content=new ScrollViewer { Content=form, MaxHeight=560 }, PrimaryButtonText="Zapisz", CloseButtonText="Anuluj" };
            dialog.PrimaryButtonClick+=(_,e)=>{if(!Valid()){e.Cancel=true;error.Text="Sprawdź dane wpisu.";}};
            if(await dialog.ShowAsync()!=ContentDialogResult.Primary) return;
            var order=(JsonObject)((ComboBoxItem)choice.SelectedItem).Tag;
            string id=order["id"]!.ToString(), date=day.Date!.Value.ToString("yyyy-MM-dd");
            int sh=shift.SelectedIndex+1;
            if(stage=="bobina") {
                await client.Rpc("mes2_add_bobina_entry",new { p_resume=string.IsNullOrWhiteSpace(resume.Text)?null:resume.Text.Trim(),
                    p_entry=new { order_id=id,day=date,machine=machine.Text.Trim(),shift=sh,produced=Integer(produced),
                        waste=Integer(waste),paper=paper.Text,capacity=Decimal(cap),roll_length=Decimal(length),
                        downtime_minutes=Integer(down),waste_reason=reason.Text,down_reason=downReason.Text,notes=notes.Text,done=done.IsChecked==true } });
            } else {
                var entry=new Dictionary<string,object?> { ["id"]=Guid.NewGuid().ToString(),["orderId"]=id,["date"]=date,
                    ["shift"]=sh.ToString(),["employees"]=new[]{client.Email},["people"]=1,["hours"]=Decimal(hours),
                    ["down"]=Integer(down),["reason"]=reason.Text,["notes"]=notes.Text };
                if(stage=="pakowanie") {
                    entry["packed"]=Integer(produced);entry["shortage"]=Integer(waste);entry["cartonWaste"]=Integer(cartons);
                } else {
                    entry["produced"]=Integer(produced);entry["wasteWrappers"]=Integer(waste);
                    entry["wasteCartons"]=Integer(cartons);entry["wasteFilters"]=Integer(filters);entry["wasteDisplay"]=Integer(display);
                    entry["componentReason"]=reason.Text;
                }
                await client.Rpc(stage=="pakowanie"?"mes2_packing_apply":"mes2_glue_apply",
                    new { p_changes=new[]{new { op="entry.insert",data=entry }} });
            }
            await Show(pageName);
        } catch(Exception ex) {
            var alert=new ContentDialog { XamlRoot=Root.XamlRoot, Title="Operacja nie powiodła się", Content=ex.Message, CloseButtonText="OK" };
            await alert.ShowAsync();
        }
    }
    private void RenderTable(string title, JsonArray rows, bool editable)
    {
        Page.Children.Add(Text(title,20,true));
        if(rows.Count==0) { Page.Children.Add(Text("Brak danych.")); return; }
        var objects=rows.OfType<JsonObject>().ToList();
        if(objects.Count==0) { Page.Children.Add(Text(string.Join(" · ",rows.Take(100).Select(x=>x?.ToString())))); return; }
        var keys=new[]{"name","date","day","machine","shift","target","produced","roll","packed","shortage","glued","paper","bobbin","remaining","waste","quantity","employee","email","role","status","due","closed","kind","capacity","roll_length","reason"}
            .Where(k=>objects.Any(o=>o[k]!=null)).Take(7).ToList();
        if(keys.Count==0) keys=objects[0].Where(p=>p.Value is JsonValue && p.Key!="id").Select(p=>p.Key).Take(7).ToList();
        if(keys.Count==0) return;
        var table=new StackPanel { Spacing=1 };
        void Row(JsonObject? o, bool header)
        {
            var grid=new Grid { Padding=new Thickness(10,9,10,9), ColumnSpacing=10 };
            foreach(var k in keys) grid.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(1,GridUnitType.Star) });
            if(editable) grid.ColumnDefinitions.Add(new ColumnDefinition { Width=new GridLength(80) });
            for(int i=0;i<keys.Count;i++) {
                var t=Text(header?Labels.GetValueOrDefault(keys[i],keys[i]):o?[keys[i]]?.ToString()??"—",13,header);
                Grid.SetColumn(t,i); grid.Children.Add(t);
            }
            if(editable && !header && o!=null && client.Permissions.Contains("bobina.order.manage")) {
                var edit=new Button { Content="Edytuj" }; edit.Click+=async (_,_)=>await EditOrder(o);
                Grid.SetColumn(edit,keys.Count); grid.Children.Add(edit);
            }
            var border=new Border { CornerRadius=new CornerRadius(4), Child=grid };
            if(header) { border.Background=Brush(Navy); foreach(var child in grid.Children.OfType<TextBlock>()) child.Foreground=Brush(Surface); }
            else { border.Background=Brush(Surface); border.BorderBrush=Brush(Line); }
            if(!header) border.BorderThickness=new Thickness(0,0,0,1);
            table.Children.Add(border);
        }
        Row(null,true);
        foreach(var o in objects.Take(1000)) Row(o,false);
        Page.Children.Add(table);
    }
    private async Task EditOrder(JsonObject? order)
    {
        var form=new StackPanel { Spacing=10, MinWidth=380 };
        var name=new TextBox { Header="Nazwa zlecenia", Text=order?["name"]?.ToString()??"" };
        var target=new TextBox { Header="Cel [szt.]", Text=order?["target"]?.ToString()??"" };
        var paper=new TextBox { Header="Papier", Text=order?["paper"]?.ToString()??"" };
        var capacity=new TextBox { Header="Pojemność bobiny [m]", Text=order?["capacity"]?.ToString()??"0" };
        var length=new TextBox { Header="Długość rolki [m]", Text=order?["roll_length"]?.ToString()??"0" };
        var due=new TextBox { Header="Termin (rrrr-mm-dd, puste = do ustalenia)", Text=order?["due"]?.ToString()??"" };
        var kind=new ComboBox { Header="Rodzaj", ItemsSource=new[]{"Pod klienta","Stock"}, SelectedIndex=order?["kind"]?.ToString()=="stock"?1:0 };
        var closed=new CheckBox { Content="Zamknięte", IsChecked=(bool?)order?["closed"]??false };
        var reason=new TextBox { Header="Powód zmiany" };
        var error=Text("");
        foreach(var c in new UIElement[]{name,target,paper,capacity,length,due,kind,closed}) form.Children.Add(c);
        if(order!=null) form.Children.Add(reason);
        form.Children.Add(error);
        var dialog=new ContentDialog { XamlRoot=Root.XamlRoot, Title=order==null?"Nowe zlecenie":"Edycja zlecenia",
            Content=new ScrollViewer { Content=form, MaxHeight=560 }, PrimaryButtonText="Zapisz", CloseButtonText="Anuluj" };
        dialog.PrimaryButtonClick+=(s,e)=> {
            if(string.IsNullOrWhiteSpace(name.Text)||!int.TryParse(target.Text,out var t)||t<1||
                !double.TryParse(capacity.Text,out var c)||c<0||!double.TryParse(length.Text,out var l)||l<0||(c>0&&l>c)||
                (due.Text.Length>0&&!DateTime.TryParseExact(due.Text,"yyyy-MM-dd",null,System.Globalization.DateTimeStyles.None,out _))||
                (order!=null&&string.IsNullOrWhiteSpace(reason.Text))) {
                e.Cancel=true; error.Text="Sprawdź dane i powód zmiany.";
            }
        };
        if(await dialog.ShowAsync()!=ContentDialogResult.Primary) return;
        try {
            int t=int.Parse(target.Text); double c=double.Parse(capacity.Text), l=double.Parse(length.Text);
            string? d=string.IsNullOrWhiteSpace(due.Text)?null:due.Text;
            string k=kind.SelectedIndex==1?"stock":"client";
            if(order==null) await client.Rpc("mes2_create_order",new { p_name=name.Text.Trim(),p_target=t,p_paper=paper.Text,p_capacity=c,p_roll_length=l,p_due=d,p_kind=k });
            else await client.Rpc("mes2_update_order",new { p_id=order["id"]?.ToString(),p_name=name.Text.Trim(),p_target=t,p_due=d,p_closed=closed.IsChecked==true,p_reason=reason.Text,p_kind=k,p_paper=paper.Text,p_capacity=c,p_length=l });
            await Show("Bobina");
        } catch(Exception ex) {
            var alert=new ContentDialog { XamlRoot=Root.XamlRoot, Title="Zapis nie powiódł się", Content=ex.Message, CloseButtonText="OK" };
            await alert.ShowAsync();
        }
    }
}
