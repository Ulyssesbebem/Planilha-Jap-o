package io.github.ulyssesbebem.planilhabar;

import android.app.Activity;
import android.content.ClipData;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/**
 * Casca Android da Planilha: mostra o app web (que vai dentro do APK) num WebView
 * e faz a ponte com o sistema: abrir planilhas tocadas em outros apps, salvar e compartilhar.
 */
public class MainActivity extends Activity {

    private static final String HOST = "appassets.androidplatform.net";
    private static final String INICIO = "https://" + HOST + "/assets/web/index.html";
    private static final int PEDIDO_ARQUIVO = 7;
    private static final String[] TIPOS = {
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "application/vnd.ms-excel",
            "application/vnd.oasis.opendocument.spreadsheet",
            "application/vnd.ms-excel.sheet.macroEnabled.12",
            "text/csv", "text/comma-separated-values", "text/plain",
            "application/octet-stream"
    };

    private WebView web;
    private ValueCallback<Uri[]> callbackArquivo;
    private boolean paginaPronta = false;
    private final List<JSONObject> pendentes = new ArrayList<>();
    private int contador = 0;

    @Override
    protected void onCreate(Bundle salvo) {
        super.onCreate(salvo);

        FrameLayout raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.parseColor("#1e6b45"));
        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);
        raiz.addView(web, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(raiz);

        // respeita a barra de status, a de navegação e o teclado (Android 15 desenha atrás delas)
        raiz.setOnApplyWindowInsetsListener((v, insets) -> {
            int topo, baixo, esq, dir;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                android.graphics.Insets teclado = insets.getInsets(WindowInsets.Type.ime());
                topo = i.top; baixo = Math.max(i.bottom, teclado.bottom); esq = i.left; dir = i.right;
            } else {
                topo = insets.getSystemWindowInsetTop(); baixo = insets.getSystemWindowInsetBottom();
                esq = insets.getSystemWindowInsetLeft(); dir = insets.getSystemWindowInsetRight();
            }
            v.setPadding(esq, topo, dir, baixo);
            return insets;
        });

        final File pastaEntrada = new File(getCacheDir(), "entrada");
        pastaEntrada.mkdirs();

        final WebViewAssetLoader carregador = new WebViewAssetLoader.Builder()
                .setDomain(HOST)
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .addPathHandler("/entrada/", caminho -> {
                    try {
                        File f = new File(pastaEntrada, new File(caminho).getName());
                        if (!f.exists()) return null;
                        return new WebResourceResponse("application/octet-stream", null, new FileInputStream(f));
                    } catch (Exception e) {
                        return null;
                    }
                })
                .build();

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return carregador.shouldInterceptRequest(req.getUrl());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                paginaPronta = true;
                avisarPagina();
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (callbackArquivo != null) callbackArquivo.onReceiveValue(null);
                callbackArquivo = cb;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, TIPOS);
                try {
                    startActivityForResult(i, PEDIDO_ARQUIVO);
                } catch (Exception e) {
                    callbackArquivo = null;
                    return false;
                }
                return true;
            }
        });

        web.addJavascriptInterface(new Ponte(), "Android");

        receberIntent(getIntent());
        web.loadUrl(INICIO);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        receberIntent(intent);
    }

    @Override
    public void onBackPressed() {
        // a página decide: fecha janela, cancela edição... ou deixa sair
        web.evaluateJavascript("window.voltar ? window.voltar() : false", r -> {
            if (!"true".equals(r)) finish();
        });
    }

    @Override
    protected void onPause() {
        super.onPause();
        // garante que tudo foi gravado antes de o app ir para o fundo
        if (paginaPronta) web.evaluateJavascript("window.salvarAgora && salvarAgora()", null);
    }

    @Override
    protected void onActivityResult(int pedido, int resultado, Intent dados) {
        super.onActivityResult(pedido, resultado, dados);
        if (pedido != PEDIDO_ARQUIVO || callbackArquivo == null) return;
        Uri[] uris = null;
        if (resultado == RESULT_OK && dados != null && dados.getData() != null) {
            Uri u = dados.getData();
            // o WebView precisa do nome com extensão: copiamos e entregamos pela ponte
            uris = null;
            callbackArquivo.onReceiveValue(null);
            callbackArquivo = null;
            receberUris(java.util.Collections.singletonList(u));
            return;
        }
        callbackArquivo.onReceiveValue(uris);
        callbackArquivo = null;
    }

    // ---------- planilhas vindas de outros apps ----------

    private void receberIntent(Intent intent) {
        if (intent == null) return;
        List<Uri> uris = new ArrayList<>();
        String acao = intent.getAction();
        if (Intent.ACTION_VIEW.equals(acao) && intent.getData() != null) {
            uris.add(intent.getData());
        } else if (Intent.ACTION_SEND.equals(acao)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) uris.add(u);
        }
        if (uris.isEmpty()) return;
        // impede que o mesmo arquivo seja reaberto ao girar a tela
        intent.setAction(Intent.ACTION_MAIN);
        receberUris(uris);
    }

    private void receberUris(List<Uri> uris) {
        File pasta = new File(getCacheDir(), "entrada");
        pasta.mkdirs();
        for (Uri u : uris) {
            try {
                String nome = nomeDe(u);
                String arquivo = System.currentTimeMillis() + "-" + (contador++);
                File destino = new File(pasta, arquivo);
                try (InputStream in = getContentResolver().openInputStream(u);
                     OutputStream out = new FileOutputStream(destino)) {
                    byte[] buf = new byte[65536];
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
                JSONObject o = new JSONObject();
                o.put("url", "https://" + HOST + "/entrada/" + arquivo);
                o.put("nome", nome);
                synchronized (pendentes) { pendentes.add(o); }
            } catch (Exception e) {
                Toast.makeText(this, "Não consegui abrir esse arquivo.", Toast.LENGTH_LONG).show();
            }
        }
        avisarPagina();
    }

    private void avisarPagina() {
        boolean tem;
        synchronized (pendentes) { tem = !pendentes.isEmpty(); }
        if (paginaPronta && tem) web.evaluateJavascript("window.receberAndroid && window.receberAndroid()", null);
    }

    private String nomeDe(Uri u) {
        String nome = null;
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) nome = c.getString(0);
        } catch (Exception ignored) {}
        if (nome == null) nome = u.getLastPathSegment();
        if (nome == null || nome.isEmpty()) nome = "planilha.xlsx";
        String tipo = getContentResolver().getType(u);
        if (!nome.matches("(?i).*\\.(xlsx|xlsm|xls|ods|csv)$")) {
            if (tipo != null && tipo.contains("csv")) nome += ".csv";
            else if (tipo != null && tipo.contains("ms-excel")) nome += ".xls";
            else if (tipo != null && tipo.contains("opendocument")) nome += ".ods";
            else nome += ".xlsx";
        }
        return nome;
    }

    // ---------- ponte com o JavaScript ----------

    private class Ponte {
        @JavascriptInterface
        public String entradas() {
            JSONArray a = new JSONArray();
            synchronized (pendentes) {
                for (JSONObject o : pendentes) a.put(o);
                pendentes.clear();
            }
            return a.toString();
        }

        @JavascriptInterface
        public boolean salvar(String base64, String nome, String mime) {
            try {
                byte[] dados = Base64.decode(base64, Base64.DEFAULT);
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.Downloads.DISPLAY_NAME, nome);
                    v.put(MediaStore.Downloads.MIME_TYPE, mime);
                    v.put(MediaStore.Downloads.IS_PENDING, 1);
                    Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                    try (OutputStream out = getContentResolver().openOutputStream(uri)) { out.write(dados); }
                    v.clear();
                    v.put(MediaStore.Downloads.IS_PENDING, 0);
                    getContentResolver().update(uri, v, null, null);
                    mensagem("Salvo em Downloads: " + nome);
                } else {
                    File pasta = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    File f = new File(pasta, nome);
                    try (OutputStream out = new FileOutputStream(f)) { out.write(dados); }
                    mensagem("Salvo em " + f.getAbsolutePath());
                }
                return true;
            } catch (Exception e) {
                mensagem("Não consegui salvar o arquivo.");
                return false;
            }
        }

        @JavascriptInterface
        public boolean compartilhar(String base64, String nome, String mime) {
            try {
                byte[] dados = Base64.decode(base64, Base64.DEFAULT);
                File pasta = new File(getCacheDir(), "compartilhar");
                pasta.mkdirs();
                File f = new File(pasta, nome.replaceAll("[\\\\/:*?\"<>|]", "_"));
                try (OutputStream out = new FileOutputStream(f)) { out.write(dados); }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".arquivos", f);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType(mime);
                i.putExtra(Intent.EXTRA_STREAM, uri);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> startActivity(Intent.createChooser(i, "Compartilhar planilha")));
                return true;
            } catch (Exception e) {
                mensagem("Não consegui compartilhar.");
                return false;
            }
        }

        @JavascriptInterface
        public boolean copiar(String texto) {
            try {
                android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("planilha", texto));
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String versao() {
            try { return getPackageManager().getPackageInfo(getPackageName(), 0).versionName; }
            catch (Exception e) { return ""; }
        }
    }

    private void mensagem(String t) {
        runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_LONG).show());
    }
}
