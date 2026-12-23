using Microsoft.UI.Xaml;

namespace Emburn.Mes.Desktop;
public partial class App : Application
{
    private Window? window;
    public App() => InitializeComponent();
    protected override void OnLaunched(LaunchActivatedEventArgs args)
    {
        string? smoke = Environment.GetEnvironmentVariable("MES_DESKTOP_SMOKE");
        try {
            window = new MainWindow();
            window.Activate();
            if (!string.IsNullOrEmpty(smoke)) {
                File.WriteAllText(smoke, "WinUI 3 window activated");
                window.DispatcherQueue.TryEnqueue(() => window.Close());
            }
        } catch(Exception ex) {
            File.WriteAllText(smoke ?? Path.Combine(Path.GetTempPath(),"mes3-startup-error.txt"),ex.ToString());
            Exit();
        }
    }
}
