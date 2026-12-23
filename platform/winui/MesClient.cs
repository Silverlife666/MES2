using System.Net.Http.Headers;
using System.Reflection;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Emburn.Mes.Desktop;

internal sealed class MesClient
{
    private readonly HttpClient http = new() { Timeout = TimeSpan.FromSeconds(30) };
    private readonly string url, key;
    private string? access, refresh;
    private DateTime expires;
    private readonly SemaphoreSlim gate = new(1, 1);
    internal string Email { get; private set; } = "";
    internal string Role { get; private set; } = "";
    internal HashSet<string> Permissions { get; private set; } = new();

    internal MesClient()
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("Emburn.Mes.Desktop.mes-config.json")
            ?? throw new InvalidOperationException("Brak konfiguracji MES.");
        var cfg = JsonNode.Parse(stream)!;
        url = cfg["url"]!.ToString().TrimEnd('/');
        key = cfg["publicKey"]!.ToString();
        if (url != "https://hjadatjvyrjexgmicggi.supabase.co" || !key.StartsWith("sb_publishable_"))
            throw new InvalidOperationException("Nieprawidłowa konfiguracja bazy.");
    }

    private async Task<JsonNode?> Send(string path, object? body, string? token = null)
    {
        using var req = new HttpRequestMessage(HttpMethod.Post, url + path);
        req.Headers.Add("apikey", key);
        if (token != null) req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        req.Content = new StringContent(JsonSerializer.Serialize(body ?? new { }), Encoding.UTF8, "application/json");
        using var response = await http.SendAsync(req);
        string text = await response.Content.ReadAsStringAsync();
        JsonNode? result = null;
        if (!string.IsNullOrWhiteSpace(text)) { try { result = JsonNode.Parse(text); } catch { } }
        if (!response.IsSuccessStatusCode)
            throw new InvalidOperationException(result?["message"]?.ToString() ?? result?["error_description"]?.ToString()
                ?? "Operacja nie powiodła się (" + (int)response.StatusCode + ").");
        return result;
    }
    private void SaveTokens(JsonNode? n)
    {
        access = n?["access_token"]?.ToString();
        refresh = n?["refresh_token"]?.ToString();
        if (string.IsNullOrEmpty(access) || string.IsNullOrEmpty(refresh)) throw new InvalidOperationException("Nieprawidłowa sesja.");
        expires = DateTime.UtcNow.AddSeconds((int?)n?["expires_in"] ?? 3600);
    }
    internal async Task SignIn(string email, string password)
    {
        Clear();
        try {
            var n = await Send("/auth/v1/token?grant_type=password", new { email = email.Trim(), password });
            SaveTokens(n);
            Email = n?["user"]?["email"]?.ToString() ?? email.Trim();
            var member = await Send("/rest/v1/rpc/mes2_my_permissions", new { }, access);
            Permissions = (member as JsonArray ?? new JsonArray()).Select(x => x?.ToString() ?? "").ToHashSet();
            // The member view applies the same server-side policies as the web client.
            using var req = new HttpRequestMessage(HttpMethod.Get, url + "/rest/v1/mes2_members?select=user_id,role,active");
            req.Headers.Add("apikey", key); req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", access);
            using var res = await http.SendAsync(req);
            if (!res.IsSuccessStatusCode) throw new InvalidOperationException("Nie udało się sprawdzić dostępu do MES.");
            var rows = JsonNode.Parse(await res.Content.ReadAsStringAsync()) as JsonArray;
            if (rows?.Count != 1 || (bool?)rows[0]?["active"] != true) throw new InvalidOperationException("Konto nie ma aktywnego dostępu.");
            Role = rows[0]!["role"]!.ToString();
        } catch { Clear(); throw; }
    }
    private async Task Ensure()
    {
        await gate.WaitAsync();
        try {
            if (access != null && expires > DateTime.UtcNow.AddMinutes(1)) return;
            if (refresh == null) throw new InvalidOperationException("Zaloguj się ponownie.");
            SaveTokens(await Send("/auth/v1/token?grant_type=refresh_token", new { refresh_token = refresh }));
        } finally { gate.Release(); }
    }
    internal async Task<string> BrowserSession()
    {
        await Ensure();
        return JsonSerializer.Serialize(new { accessToken=access,refreshToken=refresh,
            expiresAt=new DateTimeOffset(expires).ToUnixTimeMilliseconds(),accountEmail=Email });
    }
    internal void UpdateBrowserSession(JsonNode session)
    {
        string? a=session["accessToken"]?.ToString(),r=session["refreshToken"]?.ToString();
        if(string.IsNullOrEmpty(a)||string.IsNullOrEmpty(r)||session["accountEmail"]?.ToString()!=Email) return;
        if(!long.TryParse(session["expiresAt"]?.ToString(),out long ms)) return;
        access=a;refresh=r;expires=DateTimeOffset.FromUnixTimeMilliseconds(ms).UtcDateTime;
    }
    internal async Task<JsonNode?> Rpc(string name, object? body = null)
    {
        if (!System.Text.RegularExpressions.Regex.IsMatch(name, @"^mes2_[a-z_]+$")) throw new ArgumentException();
        await Ensure();
        return await Send("/rest/v1/rpc/" + name, body, access);
    }
    internal Task<JsonArray> Orders() => ReadTable("mes2_orders","name.asc");
    internal Task<JsonArray> BobinaEntries() => ReadTable("mes2_entries","day.desc");
    private async Task<JsonArray> ReadTable(string table,string order)
    {
        await Ensure();
        var all = new JsonArray();
        for (int offset = 0; ; offset += 1000)
        {
            using var req = new HttpRequestMessage(HttpMethod.Get,
                url + "/rest/v1/"+table+"?select=*&order="+order+"&limit=1000&offset=" + offset);
            req.Headers.Add("apikey", key); req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", access);
            using var res = await http.SendAsync(req);
            if (!res.IsSuccessStatusCode) throw new InvalidOperationException("Nie udało się pobrać zleceń.");
            var rows = JsonNode.Parse(await res.Content.ReadAsStringAsync()) as JsonArray ?? new JsonArray();
            foreach (var row in rows) all.Add(row?.DeepClone());
            if (rows.Count < 1000) return all;
        }
    }
    internal void Clear() { access = refresh = null; Email = Role = ""; Permissions.Clear(); expires = default; }
    internal async Task SignOut()
    {
        var token = access;
        Clear();
        if (token != null) { try { await Send("/auth/v1/logout", new { }, token); } catch { } }
    }
}
