package com.nilureshimo.shimodownloads;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

// Salva o arquivo direto na pasta Download pública do celular.
// Android 10+: MediaStore (sem permissão). Android 9-: pasta pública
// com WRITE_EXTERNAL_STORAGE pedida na hora.
@CapacitorPlugin(
        name = "ShimoDownloads",
        permissions = {
                @Permission(strings = {Manifest.permission.WRITE_EXTERNAL_STORAGE}, alias = "armazenamento")
        }
)
public class ShimoDownloadsPlugin extends Plugin {

    @PluginMethod
    public void salvar(PluginCall call) {
        String nome = call.getString("nome");
        String tipo = call.getString("tipo", "application/octet-stream");
        String base64 = call.getString("base64");
        if (nome == null || nome.trim().isEmpty() || base64 == null) {
            call.reject("Arquivo inválido.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
                && getPermissionState("armazenamento") != PermissionState.GRANTED) {
            requestPermissionForAlias("armazenamento", call, "permissaoRespondida");
            return;
        }
        gravar(call, nome.trim(), tipo, base64);
    }

    @PermissionCallback
    private void permissaoRespondida(PluginCall call) {
        if (getPermissionState("armazenamento") != PermissionState.GRANTED) {
            call.reject("Sem permissão pra salvar em Download.");
            return;
        }
        salvar(call);
    }

    private void gravar(PluginCall call, String nome, String tipo, String base64) {
        byte[] dados;
        try {
            dados = Base64.decode(base64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Arquivo inválido.");
            return;
        }
        try {
            String uri;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                uri = gravarMediaStore(nome, tipo, dados);
            } else {
                uri = gravarLegado(nome, tipo, dados);
            }
            JSObject ret = new JSObject();
            ret.put("uri", uri);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Não consegui salvar em Download.");
        }
    }

    private String gravarMediaStore(String nome, String tipo, byte[] dados) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues valores = new ContentValues();
        valores.put(MediaStore.Downloads.DISPLAY_NAME, nome);
        valores.put(MediaStore.Downloads.MIME_TYPE, tipo);
        valores.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
        valores.put(MediaStore.Downloads.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, valores);
        if (uri == null) throw new Exception("insert falhou");
        try (OutputStream saida = resolver.openOutputStream(uri)) {
            if (saida == null) throw new Exception("sem saída");
            saida.write(dados);
        } catch (Exception e) {
            resolver.delete(uri, null, null);
            throw e;
        }
        valores.clear();
        valores.put(MediaStore.Downloads.IS_PENDING, 0);
        resolver.update(uri, valores, null, null);
        return uri.toString();
    }

    private String gravarLegado(String nome, String tipo, byte[] dados) throws Exception {
        File pasta = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (!pasta.exists() && !pasta.mkdirs()) throw new Exception("sem pasta");
        File arquivo = new File(pasta, nome);
        try (FileOutputStream saida = new FileOutputStream(arquivo)) {
            saida.write(dados);
        }
        MediaScannerConnection.scanFile(
                getContext(), new String[]{arquivo.getAbsolutePath()}, new String[]{tipo}, null);
        return Uri.fromFile(arquivo).toString();
    }
}
