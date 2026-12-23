package pl.emburn.mes2;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.webkit.JavascriptInterface;
import android.util.Base64;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private static final String HOME = "https://silverlife666.github.io/MES2/";
    private WebView web;
    private MesUpdater updater;
    private ValueCallback<Uri[]> chooser;
    private byte[] pendingFile;
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        updater=new MesUpdater(this);
        web = new WebView(this);
        web.addJavascriptInterface(updater,"MesUpdates");
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setUserAgentString(settings.getUserAgentString() + " EmburnMES2-Android/14");
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public void saveFile(String name, String encoded) {
                if (encoded == null || encoded.length() > 28000000) return;
                try {
                    byte[] data = Base64.decode(encoded, Base64.DEFAULT);
                    runOnUiThread(() -> {
                        pendingFile = data;
                        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE, name.replaceAll("[/\\\\]", "_"));
                        try { startActivityForResult(intent, 102); } catch (Exception e) { pendingFile = null; }
                    });
                } catch (Exception ignored) {}
            }
        }, "MesFiles");
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = callback;
                try { startActivityForResult(params.createIntent(), 101); return true; }
                catch (Exception e) { chooser = null; callback.onReceiveValue(null); return true; }
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                if (url.startsWith(HOME)) view.evaluateJavascript(
                    "if(!window.mesDownloadHook){window.mesDownloadHook=true;document.addEventListener('click',function(e){" +
                    "var a=e.target.closest&&e.target.closest('a[download]');if(!a||!a.href.startsWith('blob:'))return;" +
                    "e.preventDefault();e.stopImmediatePropagation();fetch(a.href).then(r=>r.blob()).then(b=>{var f=new FileReader();" +
                    "f.onload=()=>MesFiles.saveFile(a.download||'plik',String(f.result).split(',')[1]);f.readAsDataURL(b)})},true)}", null);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if ("https".equals(url.getScheme()) && "silverlife666.github.io".equals(url.getHost()) && url.getPath().startsWith("/MES2/")) return false;
                if ("https".equals(url.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, url)); } catch (Exception ignored) {}
                }
                return true;
            }
        });
        setContentView(web);
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }
    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == 101 && chooser != null) {
            chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data)); chooser = null;
        }
        if (request == 102 && pendingFile != null) {
            if (result == RESULT_OK && data != null && data.getData() != null) {
                try (OutputStream out = getContentResolver().openOutputStream(data.getData())) { out.write(pendingFile); }
                catch (Exception ignored) {}
            }
            pendingFile = null;
        }
    }
    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onResume(){super.onResume();if(updater!=null)updater.resume();}
    @Override protected void onPause(){if(updater!=null)updater.pause();super.onPause();}
    @Override protected void onDestroy(){if(updater!=null)updater.destroy();if(web!=null)web.destroy();super.onDestroy();}
}
