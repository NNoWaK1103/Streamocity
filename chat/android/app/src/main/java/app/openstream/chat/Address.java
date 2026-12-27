package app.openstream.chat;

import java.net.URI;
import java.util.Locale;

/** A server origin plus an optional invite path. Plain HTTP works only for this device. */
final class Address {
    final String origin, path;

    private Address(String origin, String path) { this.origin = origin; this.path = path; }

    static Address parse(String value) {
        String s = value == null ? "" : value.trim();
        if (s.isEmpty()) throw new IllegalArgumentException("Enter a server address");
        if (!s.matches("(?i)^[a-z][a-z0-9+.-]*://.*")) s = (s.matches("(?i)^(localhost|127\\.0\\.0\\.1)([:/].*)?$") ? "http://" : "https://") + s;
        URI u;
        try { u = new URI(s); } catch (Exception e) { throw new IllegalArgumentException("That address is not valid"); }
        String host = u.getHost(), scheme = u.getScheme().toLowerCase(Locale.ROOT);
        if (host == null || u.getUserInfo() != null) throw new IllegalArgumentException("That address is not valid");
        host = host.toLowerCase(Locale.ROOT);
        boolean local = host.equals("localhost") || host.equals("127.0.0.1");
        if (!scheme.equals("https") && !(scheme.equals("http") && local)) throw new IllegalArgumentException("The server must use HTTPS");
        int port = u.getPort();
        if (port == (scheme.equals("https") ? 443 : 80)) port = -1;
        String path = u.getPath() != null && u.getPath().matches("/invite/[\\w-]+") ? u.getPath() : "/";
        return new Address(scheme + "://" + host + (port < 0 ? "" : ":" + port), path);
    }

    /** True only when the URL belongs to exactly this server. */
    static boolean same(String origin, String url) {
        try { return !origin.isEmpty() && url.contains("://") && parse(url).origin.equals(origin); } catch (RuntimeException e) { return false; }
    }
}
