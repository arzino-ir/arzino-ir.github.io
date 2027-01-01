package io.github.arzinoir.app;

import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

/** Shows the Arzino website full screen; links to anywhere else open outside the app. */
public class MainActivity extends Activity {
    private static final String HOST = "arzino-ir.github.io";
    private static final String HOME = "https://" + HOST + "/";
    // how long the site may take before the copy packed in the app is shown instead
    private static final int WAIT = 8000;
    private WebView web;
    private boolean settled;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " ArzinoApp/1.2");
        web.addJavascriptInterface(new Bridge(), "ArzinoApp");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            // added in Android 7 (our minimum), newer than the android.jar used to build, so no @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && HOST.equals(uri.getHost()) && !String.valueOf(uri.getPath()).endsWith(".apk")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) showPacked();
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                settled = true;
            }
        });
        setContentView(web);
        web.loadUrl(HOME);
        web.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (!settled) showPacked();
            }
        }, WAIT);
    }

    private static String asset(Activity a, String name) {
        try {
            InputStream in = a.getAssets().open(name);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[65536];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            in.close();
            return out.toString("UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    // same address as the real site, so saved prices and the sign-in are still there
    private void showPacked() {
        settled = true;
        web.stopLoading();
        web.loadDataWithBaseURL(HOME, asset(this, "index.html"), "text/html", "utf-8", null);
    }

    // back closes an open window first, then returns to the first tab, then leaves the app
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(function(){var d=document.querySelector('dialog[open]');if(d){d.close();return 1}"
            + "var h=document.querySelector('#tabs button');if(h&&h.getAttribute('aria-current')!=='page'){h.click();return 1}return 0})()",
            new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    if (!"1".equals(value)) finish();
                }
            });
    }

    private class Bridge {
        @JavascriptInterface
        public String seed() {
            return asset(MainActivity.this, "seed.json");
        }

        // after a successful sign-in: asks the phone's password manager to offer saving it (Android 8+)
        @JavascriptInterface
        public void savePassword() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (Build.VERSION.SDK_INT < 26) return;
                    try {
                        // newer than the android.jar used to build, so reached by name
                        Class<?> c = Class.forName("android.view.autofill.AutofillManager");
                        Object manager = getSystemService(c);
                        if (manager != null) c.getMethod("commit").invoke(manager);
                    } catch (Exception ignored) { }
                }
            });
        }

        // the share card: saved to the gallery, then handed to the phone's share menu
        @JavascriptInterface
        public void share(final String base64, final String text) {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (Build.VERSION.SDK_INT < 29) {
                        Toast.makeText(MainActivity.this, "برای فرستادن عکس، اندروید ۱۰ یا بالاتر لازمه؛ از صفحه عکس بگیر.", Toast.LENGTH_LONG).show();
                        return;
                    }
                    try {
                        ContentValues v = new ContentValues();
                        v.put(MediaStore.Images.Media.DISPLAY_NAME, "arzino-" + System.currentTimeMillis() + ".png");
                        v.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                        v.put("relative_path", "Pictures/Arzino");
                        Uri uri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
                        OutputStream out = getContentResolver().openOutputStream(uri);
                        out.write(Base64.decode(base64, Base64.DEFAULT));
                        out.close();
                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType("image/png");
                        send.putExtra(Intent.EXTRA_STREAM, uri);
                        send.putExtra(Intent.EXTRA_TEXT, text);
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(send, "فرستادن"));
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "عکس ذخیره نشد.", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }
    }
}
