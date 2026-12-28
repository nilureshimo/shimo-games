package com.nilureshimo.shimocentral;

import android.content.pm.PackageManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;

// Ponte local do Shimo Central com os serviços do aparelho.
//
// Segurança: o APK é público, então aqui não mora segredo nenhum. O
// plugin só aceita ações desta lista fixa e roda um script fixo como
// usuário do Termux (root serve só pra atravessar a pasta privada dele
// e cair pro usuário certo; o trabalho roda sem root). O pedido vai
// pelo stdin em JSON, nunca montado em linha de comando. Quem autoriza
// é o dono do aparelho, na tela do Magisk, na primeira abertura.
@CapacitorPlugin(name = "ShimoCentral")
public class ShimoCentralPlugin extends Plugin {

    private static final Set<String> ACOES = new HashSet<>(Arrays.asList(
            "estado", "alternar", "reiniciar", "reiniciarTudo", "logs",
            "gamesDetalhe", "avisoGeral", "fecharSala", "expulsar", "banir",
            "botDetalhe", "botVerificado", "botAtualizar",
            "fluxDetalhe", "fluxCancelar", "fluxLimpar", "ferramenta",
            "atualizarApp", "abrirApp", "versoes",
            "backup", "manterVivos", "atualizarLab",
            "servicoSalvar", "servicoRemover", "servicoDetalhe"
    ));

    // Script fixo: acha a pasta do lab pelo atalho que ele instala e
    // roda a ponte (src/central.js) com o node do Termux.
    private static final String SCRIPT =
            "export HOME=/data/data/com.termux/files/home; " +
            "export PREFIX=/data/data/com.termux/files/usr; " +
            "export PATH=$PREFIX/bin:$PATH; " +
            "export TMPDIR=$PREFIX/tmp; " +
            "ROOT=$(sed -n 's/.*chmod +x \"\\([^\"]*\\)\\/bin\\/lab\".*/\\1/p' $PREFIX/bin/lab 2>/dev/null | head -1); " +
            "if [ -z \"$ROOT\" ] || [ ! -f \"$ROOT/src/central.js\" ]; then " +
            "for d in $HOME/shimo-lab $HOME/lab $HOME/ShimoLab; do " +
            "if [ -f \"$d/src/central.js\" ]; then ROOT=$d; break; fi; done; fi; " +
            "if [ -z \"$ROOT\" ] || [ ! -f \"$ROOT/src/central.js\" ]; then exit 42; fi; " +
            "cd \"$ROOT\" && exec $PREFIX/bin/node src/central.js";

    @PluginMethod
    public void executar(PluginCall call) {
        String pedido = call.getString("pedido");
        if (pedido == null || pedido.length() > 100_000) {
            call.reject("Erro de conexão");
            return;
        }
        String acao;
        try {
            acao = new JSONObject(pedido).optString("acao", "");
        } catch (Exception e) {
            call.reject("Erro de conexão");
            return;
        }
        if (!ACOES.contains(acao)) {
            call.reject("Erro de conexão");
            return;
        }
        int segundos = Math.max(10, Math.min(900, call.getInt("segundos", 120)));
        new Thread(() -> {
            try {
                String resposta = rodar(pedido, segundos);
                JSObject ret = new JSObject();
                ret.put("resposta", resposta);
                call.resolve(ret);
            } catch (Exception e) {
                call.reject("Erro de conexão");
            }
        }).start();
    }

    private String rodar(String pedido, int segundos) throws Exception {
        int uidTermux;
        try {
            uidTermux = getContext().getPackageManager()
                    .getApplicationInfo("com.termux", 0).uid;
        } catch (PackageManager.NameNotFoundException e) {
            throw new Exception("sem termux");
        }
        // su <uid> -c: entra como root só pra virar o usuário do Termux.
        Process processo = new ProcessBuilder("su", String.valueOf(uidTermux), "-c", SCRIPT)
                .redirectErrorStream(false)
                .start();
        try (OutputStream stdin = processo.getOutputStream()) {
            stdin.write(pedido.getBytes(StandardCharsets.UTF_8));
            stdin.flush();
        }
        StringBuilder saida = new StringBuilder();
        Thread leitor = new Thread(() -> {
            try (BufferedReader r = new BufferedReader(
                    new InputStreamReader(processo.getInputStream(), StandardCharsets.UTF_8))) {
                String linha;
                while ((linha = r.readLine()) != null) saida.append(linha);
            } catch (Exception ignored) { }
        });
        leitor.start();
        // Drena o stderr pra não travar o processo; ele não vai pra tela.
        Thread dreno = new Thread(() -> {
            try (BufferedReader r = new BufferedReader(
                    new InputStreamReader(processo.getErrorStream(), StandardCharsets.UTF_8))) {
                while (r.readLine() != null) { }
            } catch (Exception ignored) { }
        });
        dreno.start();
        if (!processo.waitFor(segundos, TimeUnit.SECONDS)) {
            processo.destroyForcibly();
            throw new Exception("demorou");
        }
        leitor.join(2000);
        if (processo.exitValue() != 0 || saida.length() == 0) {
            throw new Exception("falhou " + processo.exitValue());
        }
        return saida.toString();
    }
}
