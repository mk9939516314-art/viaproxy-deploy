import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

public class Mux {
    static final int SIGNAL = 19140, VIA = 19141;
    static final Path ALLOW = Path.of("java-allowlist.txt");
    // The panel container has no "java" on PATH; reuse the JRE that runs Mux itself.
    static final String JAVA = Path.of(System.getProperty("java.home"), "bin", "java").toString();

    public static void main(String[] args) throws Exception {
        int port = Integer.parseInt(System.getenv().getOrDefault("SERVER_PORT", "25518"));
        properties(port);
        if (!Files.exists(ALLOW)) Files.createFile(ALLOW);
        ServerSocket server = new ServerSocket(port);
        // BEDROCK_CMD set (self-host): run the native server. Unset (panel): old Launcher jar.
        String cmd = System.getenv("BEDROCK_CMD");
        Process bedrock = (cmd == null
                ? new ProcessBuilder(JAVA, "-Xmx256M", "-cp", "bedrock.jar", "Launcher")
                : new ProcessBuilder("sh", "-c", "exec " + cmd))
                .redirectErrorStream(true).start();
        pump(bedrock, "");
        new File("viaproxy").mkdirs();
        if (!Files.exists(Path.of("viaproxy.jar"))) System.out.println("[mux] WARNING: viaproxy.jar missing in " + Path.of("").toAbsolutePath());
        // NOTE: ViaProxy's CLI flag names have changed across releases (3.4.x used
        // --target-address/--target-version/--proxy-online-mode; 3.5.x reverted to
        // --backend-address/--backend-version/--frontend-online-mode). ViaProxy's CLI parser
        // silently IGNORES unrecognized flags and falls back to defaults instead of erroring,
        // so a flag-name mismatch here fails silently (wrong backend address/version) rather
        // than crashing - always verify flag names against `--help` for the pinned jar version.
        List<String> viaArgs = new ArrayList<>(List.of(JAVA, "-Djdk.lang.Process.launchMechanism=VFORK", "-Xmx512M", "-jar", "../viaproxy.jar", "cli",
                "--bind-address", "0.0.0.0:" + VIA,
                "--backend-address", "127.0.0.1:" + SIGNAL,
                "--backend-version", System.getenv().getOrDefault("VIA_VERSION", "Bedrock 1.26.70"),
                "--auth-method", System.getenv().getOrDefault("AUTH_METHOD", "ACCOUNT")));
        if (viaArgs.contains("ACCOUNT")) viaArgs.addAll(List.of("--minecraft-account-index", "0"));
        viaArgs.addAll(List.of("--frontend-online-mode", System.getenv().getOrDefault("FRONTEND_ONLINE", "true")));
        Process via = new ProcessBuilder(viaArgs)
                .directory(new File("viaproxy")).redirectErrorStream(true).start();
        pump(via, "[via] ");
        Runtime.getRuntime().addShutdownHook(new Thread(() -> { via.destroy(); bedrock.destroy(); }));
        daemon(() -> console(bedrock, via));
        daemon(() -> accept(server));
        System.out.println("[mux] Java + Bedrock on port " + port);
        System.exit(bedrock.waitFor());
    }

    static void properties(int port) throws IOException {
        Path file = Path.of("server.properties");
        if (!Files.exists(file)) return;
        Path backup = Path.of("server.properties.before-mux");
        if (!Files.exists(backup)) Files.copy(file, backup);
        List<String> lines = new ArrayList<>(Files.readAllLines(file));
        lines.removeIf(l -> l.startsWith("server-port=") || l.startsWith("server-udp-ports="));
        lines.add("server-port=" + SIGNAL);
        lines.add("server-udp-ports=" + port);
        Files.write(file, lines);
    }

    static void daemon(Runnable r) { Thread t = new Thread(r); t.setDaemon(true); t.start(); }

    static void pump(Process p, String prefix) {
        daemon(() -> {
            try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream()))) {
                for (String l; (l = r.readLine()) != null; ) System.out.println(prefix + l);
            } catch (IOException ignored) { }
        });
    }

    static void console(Process bedrock, Process via) {
        try (BufferedReader r = new BufferedReader(new InputStreamReader(System.in))) {
            for (String l; (l = r.readLine()) != null; ) {
                if (l.startsWith("java allow ")) {
                    Files.writeString(ALLOW, l.substring(11).trim() + "\n", StandardOpenOption.APPEND);
                    System.out.println("[mux] Allowed " + l.substring(11).trim());
                    continue;
                }
                boolean toVia = l.startsWith("via ");
                Process target = toVia ? via : bedrock;
                target.getOutputStream().write(((toVia ? l.substring(4) : l) + "\n").getBytes(StandardCharsets.UTF_8));
                target.getOutputStream().flush();
            }
        } catch (IOException e) { System.out.println("[mux] console: " + e); }
    }

    static void accept(ServerSocket server) {
        while (true) {
            try { Socket c = server.accept(); daemon(() -> route(c)); }
            catch (IOException e) { System.out.println("[mux] accept: " + e); return; }
        }
    }

    static int read(InputStream in, OutputStream seen) throws IOException {
        int b = in.read();
        if (b < 0) throw new EOFException();
        seen.write(b);
        return b;
    }

    static int varInt(InputStream in, OutputStream seen) throws IOException {
        int value = 0;
        for (int shift = 0; shift < 35; shift += 7) {
            int b = read(in, seen);
            value |= (b & 127) << shift;
            if (b < 128) return value;
        }
        throw new IOException("bad varint");
    }

    static byte[] bytes(InputStream in, OutputStream seen, int n) throws IOException {
        if (n < 0 || n > 1024) throw new IOException("bad length");
        byte[] out = new byte[n];
        for (int i = 0; i < n; i++) out[i] = (byte) read(in, seen);
        return out;
    }

    static void route(Socket client) {
        try (client) {
            client.setSoTimeout(15000);
            InputStream in = client.getInputStream();
            ByteArrayOutputStream seen = new ByteArrayOutputStream();
            // Java handshake: length, then packet id 0. Anything else is Bedrock HTTP signaling.
            int first = read(in, seen), second = read(in, seen);
            boolean java = first < 128 ? second == 0 : read(in, seen) == 0;
            if (java) {
                if (first >= 128) throw new IOException("oversized handshake");
                varInt(in, seen);                       // protocol
                bytes(in, seen, varInt(in, seen));      // host
                bytes(in, seen, 2);                     // port
                if (varInt(in, seen) != 1) {            // login or transfer
                    varInt(in, seen); varInt(in, seen); // length, id
                    String name = new String(bytes(in, seen, varInt(in, seen)), StandardCharsets.UTF_8);
                    if (Files.readAllLines(ALLOW).stream().noneMatch(name::equalsIgnoreCase)) {
                        System.out.println("[mux] Blocked Java player " + name + ". To allow: java allow " + name);
                        return;
                    }
                }
            }
            client.setSoTimeout(0);
            try (Socket backend = new Socket("127.0.0.1", java ? VIA : SIGNAL)) {
                backend.getOutputStream().write(seen.toByteArray());
                daemon(() -> copy(backend, client));
                copy(client, backend);
            }
        } catch (IOException ignored) { }
    }

    static void copy(Socket from, Socket to) {
        try { from.getInputStream().transferTo(to.getOutputStream()); } catch (IOException ignored) { }
        try { from.close(); to.close(); } catch (IOException ignored) { }
    }
}
